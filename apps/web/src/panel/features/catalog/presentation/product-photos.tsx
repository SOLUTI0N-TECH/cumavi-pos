'use client';

import { Button, Card, CardHeader, cn } from '@cumavi-pos/ui';
import { ChevronLeft, ChevronRight, ImagePlus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ChangeEvent, type ReactNode, useRef } from 'react';
import { toast } from 'sonner';

import { type DraftImage, MAX_PRODUCT_IMAGES } from '../domain/product';

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
let draftImageCounter = 0;

/** PRO-R11: up to 10 JPG, PNG or WebP photos of 5 MB; the first one is the main photo. */
export function ProductPhotos({
  images,
  onChange,
  disabled,
}: {
  images: DraftImage[];
  onChange: (images: DraftImage[]) => void;
  disabled: boolean;
}) {
  const t = useTranslations('panel.catalog.form');
  const input = useRef<HTMLInputElement>(null);

  function add(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    const accepted: DraftImage[] = [];
    for (const file of files) {
      if (!PHOTO_TYPES.includes(file.type)) {
        toast.error(t('photoInvalidType'));
        continue;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        toast.error(t('photoTooLarge'));
        continue;
      }
      accepted.push({ id: `draft-image-${(draftImageCounter += 1)}`, url: URL.createObjectURL(file), file });
    }
    if (images.length + accepted.length > MAX_PRODUCT_IMAGES) toast.error(t('tooManyPhotos'));
    onChange([...images, ...accepted].slice(0, MAX_PRODUCT_IMAGES));
  }

  function move(index: number, to: number) {
    const next = [...images];
    const [image] = next.splice(index, 1);
    next.splice(to, 0, image!);
    onChange(next);
  }

  return (
    <Card>
      <CardHeader title={t('photosTitle')} description={t('photosHint')} />
      <ul className="grid grid-cols-3 gap-3">
        {images.map((image, index) => (
          <li key={image.id} className="group relative">
            {/* Previews of local files and storage URLs; nothing to optimize here. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={image.url}
              alt={t('photoNumber', { number: index + 1 })}
              className={cn(
                'aspect-square w-full rounded-xl border object-cover',
                index === 0 ? 'border-ink' : 'border-divider',
              )}
            />
            {index === 0 && (
              <span className="absolute top-1.5 left-1.5 rounded-full bg-ink px-2 py-0.5 text-[11px] font-semibold text-white">
                {t('main')}
              </span>
            )}
            {!disabled && (
              <div className="mt-1 flex justify-center gap-0.5">
                <IconButton label={t('movePhotoLeft')} disabled={index === 0} onClick={() => move(index, index - 1)}>
                  <ChevronLeft className="size-4" />
                </IconButton>
                <IconButton label={t('removePhoto')} onClick={() => onChange(images.filter((other) => other !== image))}>
                  <Trash2 className="size-4" />
                </IconButton>
                <IconButton
                  label={t('movePhotoRight')}
                  disabled={index === images.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  <ChevronRight className="size-4" />
                </IconButton>
              </div>
            )}
          </li>
        ))}
        {!disabled && images.length < MAX_PRODUCT_IMAGES && (
          <li>
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border-soft text-[13px] font-semibold text-secondary transition hover:border-ink hover:text-primary"
            >
              <ImagePlus className="size-6" />
              {t('addPhotos')}
            </button>
          </li>
        )}
      </ul>
      <input ref={input} type="file" accept={PHOTO_TYPES.join(',')} multiple hidden onChange={add} />
    </Card>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      size="sm"
      variant="ghost"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="size-8 px-0 disabled:opacity-30"
    >
      {children}
    </Button>
  );
}
