import { createContext, useContext } from 'react';

/** Asks a question; `action` is the text of the button that means yes. */
export type Confirm = (question: string, action: string) => Promise<boolean>;

export const ConfirmContext = createContext<Confirm>(async () => false);

export const useConfirm = () => useContext(ConfirmContext);
