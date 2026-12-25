import { useEffect, useRef, useState } from 'react';

/** Copies text and reports which key was copied last, for 2 seconds. */
export default function useCopy() {
  const [copiedKey, setCopiedKey] = useState(null);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async (text, key = 'default') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return false;
    }
    setCopiedKey(key);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopiedKey(null), 2000);
    return true;
  };

  return { copy, copiedKey };
}
