import { normalizeText } from './codes';

// `/v1/categories` (docs/modulos/categorias.md §7, the contract of the app's F2).

export interface Category {
  id: string;
  name: string;
  sortOrder: number;
  isArchived: boolean;
  productCount: number;
}

export interface CategoriesRepository {
  list(includeArchived: boolean): Promise<Category[]>;
  create(name: string): Promise<Category>;
  rename(id: string, name: string): Promise<Category>;
  setArchived(id: string, isArchived: boolean): Promise<Category>;
  /** CAT-R5: every non-archived id, in the new order. */
  reorder(ids: string[]): Promise<void>;
}

/** CAT-R1: 2–30 characters after trimming. */
export function categoryNameProblem(name: string): 'categoryNameInvalid' | null {
  const length = name.trim().length;
  return length < 2 || length > 30 ? 'categoryNameInvalid' : null;
}

/** CAT-R2: unique ignoring case and accents, archived ones included. */
export function isCategoryNameTaken(categories: readonly Category[], name: string, exceptId?: string): boolean {
  const normalized = normalizeText(name);
  return categories.some((category) => category.id !== exceptId && normalizeText(category.name) === normalized);
}

/** Moves one id up or down in the order; used by the arrow buttons and drag and drop. */
export function moveInOrder(ids: readonly string[], id: string, to: number): string[] {
  const from = ids.indexOf(id);
  if (from === -1 || to < 0 || to >= ids.length || from === to) return [...ids];
  const next = [...ids];
  next.splice(from, 1);
  next.splice(to, 0, id);
  return next;
}
