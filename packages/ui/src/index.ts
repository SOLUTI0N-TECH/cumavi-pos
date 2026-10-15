// Shared UI of the CUMAVI web apps (store, business panel, superadmin).
// Components take their texts as props: no i18n library inside this package.

export { cn } from './lib/cn';
export { formatMoney } from './lib/format-money';

export { AppShell, navItemClasses, SidebarSection, useAppShell } from './app-shell';
export { Avatar, initialsOf } from './avatar';
export { Button, type ButtonProps, buttonClasses } from './button';
export { Card, CardHeader, StatCard } from './card';
export { Chip, type ChipProps } from './chip';
export { ConfirmDialog, type ConfirmDialogProps } from './confirm-dialog';
export { Dialog, type DialogProps } from './dialog';
export {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './dropdown-menu';
export { EmptyState } from './empty-state';
export { Field, type FieldProps, fieldMessageId } from './field';
export { Input, inputClasses, type InputProps } from './input';
export { PageHeader } from './page-header';
export { pageCountOf, Pagination, type PaginationProps } from './pagination';
export { QuantityStepper, type QuantityStepperProps } from './quantity-stepper';
export { SearchField, type SearchFieldProps } from './search-field';
export { Select, type SelectProps } from './select';
export { Sheet, type SheetProps } from './sheet';
export { Skeleton } from './skeleton';
export { Spinner } from './spinner';
export { StatusPill } from './status-pill';
export { Switch, type SwitchProps } from './switch';
export { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from './table';
export { Textarea, type TextareaProps } from './textarea';
