import 'dart:async';

import 'package:equatable/equatable.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

import 'api_session.dart';
import 'json.dart';

/// Something the backend pushed (`order.created`, `notification.created`…).
final class RealtimeEvent extends Equatable {
  const RealtimeEvent(this.name, this.data);

  final String name;
  final Json data;

  @override
  List<Object?> get props => <Object?>[name, data];
}

/// What [RealtimeClient] needs of a socket.io connection; faked in tests.
abstract interface class RealtimeSocket {
  bool get connected;

  void connect();

  void disconnect();

  void onConnect(void Function() handler);

  void onDisconnect(void Function() handler);

  void on(String event, void Function(Object? data) handler);

  void emitWithAck(String event, Json data, void Function(Object? ack) ack);

  void dispose();
}

/// Builds the socket of `url`; [token] is read on every (re)connection.
typedef RealtimeSocketFactory = RealtimeSocket Function(
  String url,
  String? Function() token,
);

/// The backend's socket (`/realtime`) while the app is in the foreground
/// and signed in, subscribed to the active business and branch.
///
/// Missed events are not replayed: after a reconnection [resynced] fires so
/// the screens reload what they show.
final class RealtimeClient {
  RealtimeClient({
    required String baseUrl,
    required ApiSession session,
    RealtimeSocketFactory? socketFactory,
  }) : _session = session,
       _socket = (socketFactory ?? SocketIoRealtimeSocket.new)(
         '$baseUrl/realtime',
         () => session.accessToken,
       ) {
    _socket
      ..onConnect(_subscribe)
      ..onDisconnect(() => _subscribedTo = null)
      ..on('error', _onError);
    for (final String name in forwarded) {
      _socket.on(name, (Object? data) {
        if (data is Json) _events.add(RealtimeEvent(name, data));
      });
    }
    _changes = session.changes.listen((_) => _sync());
    _sync();
  }

  /// The events the app listens to.
  static const List<String> forwarded = <String>[
    'order.created',
    'order.updated',
    'notification.created',
  ];

  final ApiSession _session;
  final RealtimeSocket _socket;
  final StreamController<RealtimeEvent> _events =
      StreamController<RealtimeEvent>.broadcast();
  final StreamController<void> _resynced = StreamController<void>.broadcast();
  late final StreamSubscription<void> _changes;

  /// `businessId/branchId` of the rooms joined.
  String? _subscribedTo;

  /// The user whose token opened the socket: another user (PIN switch)
  /// needs a new connection, not just new rooms.
  String? _connectedAs;
  bool _subscribedOnce = false;
  bool _paused = false;
  bool _retriedAuth = false;

  Stream<RealtimeEvent> get events => _events.stream;

  /// Subscribed again after losing the connection: reload.
  Stream<void> get resynced => _resynced.stream;

  /// The app went to the background: the push notifications take over.
  void pause() {
    _paused = true;
    _socket.disconnect();
  }

  void resume() {
    _paused = false;
    _sync();
  }

  Future<void> dispose() async {
    await _changes.cancel();
    _socket.dispose();
    await _events.close();
    await _resynced.close();
  }

  String? get _context => switch ((_session.businessId, _session.branchId)) {
    (final String business, final String? branch) => '$business/$branch',
    _ => null,
  };

  void _sync() {
    final String? context = _context;
    if (_paused || !_session.isSignedIn || context == null) {
      if (_socket.connected) _socket.disconnect();
      _subscribedTo = null;
      return;
    }
    if (_socket.connected && _connectedAs != _session.userId) {
      _socket.disconnect();
      _subscribedTo = null;
    }
    if (!_socket.connected) {
      _connectedAs = _session.userId;
      _socket.connect();
    } else if (_subscribedTo != context) {
      _subscribe();
    }
  }

  void _subscribe() {
    final String? businessId = _session.businessId;
    final String? context = _context;
    if (businessId == null || context == null) return;
    _socket.emitWithAck(
      'subscribe',
      <String, Object?>{
        'businessId': businessId,
        'branchId': ?_session.branchId,
      },
      (Object? ack) {
        if (ack is! Json || ack['ok'] != true) return;
        _subscribedTo = context;
        _retriedAuth = false;
        if (_subscribedOnce) _resynced.add(null);
        _subscribedOnce = true;
      },
    );
  }

  /// The server rejected the token and hung up: renew it and try once.
  Future<void> _onError(Object? data) async {
    if (data is! Json || data['code'] != 'unauthenticated' || _retriedAuth) {
      return;
    }
    _retriedAuth = true;
    if (await _session.refresh()) _sync();
  }
}

/// [RealtimeSocket] over `socket_io_client`: websocket only, reconnecting
/// by itself, with the current access token on every handshake.
final class SocketIoRealtimeSocket implements RealtimeSocket {
  SocketIoRealtimeSocket(String url, String? Function() token)
    : _socket = io.io(
        url,
        io.OptionBuilder()
            .setTransports(<String>['websocket'])
            .disableAutoConnect()
            .enableReconnection()
            // Not shared with an older client of the same URL.
            .enableForceNew()
            .setAuthFn(
              (void Function(Map<dynamic, dynamic> auth) send) =>
                  send(<String, Object?>{'token': token()}),
            )
            .build(),
      );

  final io.Socket _socket;

  @override
  bool get connected => _socket.connected;

  @override
  void connect() => _socket.connect();

  @override
  void disconnect() => _socket.disconnect();

  @override
  void onConnect(void Function() handler) =>
      _socket.onConnect((_) => handler());

  @override
  void onDisconnect(void Function() handler) =>
      _socket.onDisconnect((_) => handler());

  @override
  void on(String event, void Function(Object? data) handler) =>
      _socket.on(event, (Object? data) => handler(_json(data)));

  @override
  void emitWithAck(String event, Json data, void Function(Object? ack) ack) =>
      _socket.emitWithAck(
        event,
        data,
        ack: (Object? reply) => ack(_json(reply)),
      );

  @override
  void dispose() => _socket.dispose();

  /// Payloads come as `Map<dynamic, dynamic>`.
  static Object? _json(Object? data) =>
      data is Map ? Map<String, Object?>.from(data) : data;
}
