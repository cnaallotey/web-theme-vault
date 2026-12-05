export interface ActionResult<T = undefined> {
  ok: boolean;
  message?: string;
  details?: string[];
  data?: T;
}

export const initialResult: ActionResult<never> = { ok: false };
