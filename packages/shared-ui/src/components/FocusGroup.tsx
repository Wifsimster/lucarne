import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

interface FocusGroupValue {
  active: boolean;
  enter: (owner: object) => void;
  leave: (owner: object) => void;
}

const IDLE: FocusGroupValue = { active: false, enter: () => undefined, leave: () => undefined };

const FocusGroupContext = createContext<FocusGroupValue>(IDLE);

export function FocusGroup({ children }: { children: React.ReactNode }) {
  const [active, setActive] = useState(false);
  const owner = useRef<object | null>(null);
  const enter = useCallback((next: object) => {
    owner.current = next;
    setActive(true);
  }, []);
  const leave = useCallback((previous: object) => {
    if (owner.current !== previous) return;
    owner.current = null;
    setActive(false);
  }, []);
  const value = useMemo(() => ({ active, enter, leave }), [active, enter, leave]);
  return <FocusGroupContext.Provider value={value}>{children}</FocusGroupContext.Provider>;
}

export const useFocusGroup = (): FocusGroupValue => useContext(FocusGroupContext);
