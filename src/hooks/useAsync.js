import { useCallback, useEffect, useRef, useState } from 'react';

/** Run an async loader, track loading/error, and expose reload(). Ignores stale responses. */
export function useAsync(loader, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const seq = useRef(0);

  const run = useCallback(async () => {
    const id = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await loader();
      if (id === seq.current) setState({ data, loading: false, error: null });
      return data;
    } catch (e) {
      if (id === seq.current) setState((s) => ({ ...s, loading: false, error: e.message || 'Something went wrong.' }));
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => { run(); }, [run]);

  return { ...state, reload: run, setData: (data) => setState((s) => ({ ...s, data })) };
}
