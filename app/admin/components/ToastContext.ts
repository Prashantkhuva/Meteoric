"use client";

import { createContext, useContext } from "react";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export type AddToast = (
  message: string,
  type?: string,
  action?: ToastAction,
) => void;

export const ToastContext = createContext<AddToast | null>(null);

export function useToast(): AddToast {
  return useContext(ToastContext) as AddToast;
}
