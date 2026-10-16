'use client';

import { Button, Card, CardHeader, cn, EmptyState, Input, PageHeader } from '@cumavi-pos/ui';
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, FolderOpen, GripVertical, Pencil, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type DragEvent, type FormEvent, type ReactNode, useState } from 'react';
import { toast } from 'sonner';

import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useErrorText } from '@/panel/shared/use-error-text';
import { useValidationText } from '@/panel/shared/use-validation-text';
import { type Category, categoryNameProblem, isCategoryNameTaken, moveInOrder } from '../domain/category';
import { CatalogTabs } from './catalog-tabs';
import { NameDialog } from './name-dialog';
import { useCategories, useCategoryMutations } from './use-catalog';

/** Productos → Categorías (N2): create, rename, order and archive (categorias.md). */
export function CategoriesView() {
  const t = useTranslations('panel.catalog');
  const categories = useCategories(true);

  return (
    <RequirePermission anyOf={['category.manage']}>
      <PageHeader title={t('products.title')} />
      <CatalogTabs />
      {categories.isPending ? (
        <PageSkeleton blocks={2} />
      ) : categories.isError ? (
        <LoadError error={categories.error} onRetry={() => categories.refetch()} />
      ) : (
        <CategoriesEditor categories={categories.data} />
      )}
    </RequirePermission>
  );
}

function CategoriesEditor({ categories }: { categories: Category[] }) {
  const t = useTranslations('panel.catalog.categories');
  const errorText = useErrorText();
  const { setArchived, reorder } = useCategoryMutations();
  const active = categories.filter((category) => !category.isArchived);
  const archived = categories.filter((category) => category.isArchived);
  // A move shows at once; when the server's order changes (saved or refetched) it wins again.
  const serverOrder = active.map((category) => category.id);
  const [moved, setMoved] = useState<{ base: string; ids: string[] } | null>(null);
  const order = moved && moved.base === serverOrder.join() ? moved.ids : serverOrder;
  const [renaming, setRenaming] = useState<Category | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const byId = new Map(categories.map((category) => [category.id, category]));

  async function move(id: string, to: number) {
    const next = moveInOrder(order, id, to);
    if (next.join() === order.join()) return;
    setMoved({ base: serverOrder.join(), ids: next });
    try {
      await reorder.mutateAsync(next);
      toast.success(t('reordered'));
    } catch (error) {
      setMoved(null);
      toast.error(errorText(error));
    }
  }

  async function archive(category: Category, isArchived: boolean) {
    try {
      await setArchived.mutateAsync({ id: category.id, isArchived });
      toast.success(isArchived ? t('archived') : t('restored'));
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  function onDrop(event: DragEvent, targetId: string) {
    event.preventDefault();
    if (dragging && dragging !== targetId) void move(dragging, order.indexOf(targetId));
    setDragging(null);
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
      <Card>
        <CardHeader title={t('title')} description={`${t('description')} ${t('dragHint')}`} />
        <NewCategoryForm categories={categories} />
        {order.length === 0 ? (
          <EmptyState
            className="mt-4"
            icon={<FolderOpen className="size-7" />}
            title={t('emptyTitle')}
            message={t('emptyMessage')}
            dashed
          />
        ) : (
          <ol className="mt-4 flex flex-col divide-y divide-divider-soft rounded-xl border border-divider">
            {order.map((id, index) => {
              const category = byId.get(id);
              if (!category) return null;
              return (
                <li
                  key={id}
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = 'move';
                    setDragging(id);
                  }}
                  onDragEnd={() => setDragging(null)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => onDrop(event, id)}
                  className={cn('flex items-center gap-2 px-3 py-2.5', dragging === id && 'opacity-40')}
                >
                  <GripVertical aria-hidden className="size-4 shrink-0 cursor-grab text-placeholder" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-semibold">{category.name}</span>
                    <span className="text-[13px] text-secondary">{t('products', { count: category.productCount })}</span>
                  </span>
                  <IconAction label={t('moveUp', { name: category.name })} disabled={index === 0} onClick={() => move(id, index - 1)}>
                    <ArrowUp className="size-4" />
                  </IconAction>
                  <IconAction
                    label={t('moveDown', { name: category.name })}
                    disabled={index === order.length - 1}
                    onClick={() => move(id, index + 1)}
                  >
                    <ArrowDown className="size-4" />
                  </IconAction>
                  <IconAction label={t('rename')} onClick={() => setRenaming(category)}>
                    <Pencil className="size-4" />
                  </IconAction>
                  <IconAction label={t('archive')} onClick={() => archive(category, true)}>
                    <Archive className="size-4" />
                  </IconAction>
                </li>
              );
            })}
          </ol>
        )}
      </Card>

      <Card>
        <CardHeader title={t('archivedTitle')} description={t('archivedHint')} />
        {archived.length === 0 ? (
          <p className="text-sm text-secondary">—</p>
        ) : (
          <ul className="flex flex-col divide-y divide-divider-soft">
            {archived.map((category) => (
              <li key={category.id} className="flex items-center gap-2 py-2.5">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-semibold text-secondary">{category.name}</span>
                  <span className="text-[13px] text-secondary">{t('products', { count: category.productCount })}</span>
                </span>
                <Button size="sm" variant="secondary" onClick={() => archive(category, false)}>
                  <ArchiveRestore className="size-4" />
                  {t('restore')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {renaming && (
        <RenameCategoryDialog category={renaming} categories={categories} onClose={() => setRenaming(null)} />
      )}
    </div>
  );
}

function NewCategoryForm({ categories }: { categories: Category[] }) {
  const t = useTranslations('panel.catalog.categories');
  const errorText = useErrorText();
  const validationText = useValidationText();
  const { create } = useCategoryMutations();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const problem = categoryNameProblem(name);
    if (problem) {
      setError(validationText(problem) ?? null);
      return;
    }
    if (isCategoryNameTaken(categories, name)) {
      setError(errorText('categoryNameTaken'));
      return;
    }
    try {
      await create.mutateAsync(name.trim());
      setName('');
      toast.success(t('created'));
    } catch (caught) {
      setError(errorText(caught));
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-1.5">
      <div className="flex gap-2">
        <Input
          aria-label={t('nameLabel')}
          placeholder={t('namePlaceholder')}
          value={name}
          maxLength={30}
          invalid={Boolean(error)}
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
        />
        <Button type="submit" loading={create.isPending}>
          <Plus className="size-4" />
          {t('add')}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-[13px] text-error-text">
          {error}
        </p>
      )}
    </form>
  );
}

function RenameCategoryDialog({
  category,
  categories,
  onClose,
}: {
  category: Category;
  categories: Category[];
  onClose: () => void;
}) {
  const t = useTranslations('panel.catalog.categories');
  const { rename } = useCategoryMutations();
  return (
    <NameDialog
      title={t('renameTitle', { name: category.name })}
      label={t('nameLabel')}
      initial={category.name}
      maxLength={30}
      validate={(name) =>
        categoryNameProblem(name) ?? (isCategoryNameTaken(categories, name, category.id) ? 'categoryNameTaken' : null)
      }
      onSubmit={async (name) => {
        await rename.mutateAsync({ id: category.id, name });
        toast.success(t('renamed'));
      }}
      onClose={onClose}
    />
  );
}

function IconAction({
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
      className="size-9 shrink-0 px-0 disabled:opacity-30"
    >
      {children}
    </Button>
  );
}
