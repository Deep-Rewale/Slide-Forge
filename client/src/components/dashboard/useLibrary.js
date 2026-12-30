import { useEffect, useRef, useState } from 'react';
import useAsync from '../../hooks/useAsync.js';
import * as projects from '../../services/project.service.js';

const pageSize = 12;
const busy = (deck) => ['analyzing', 'generating'].includes(deck.status);

// Project detail already includes plans. Fetch in small batches, never one request
// per cover. A failed project must not hide the rest of the library.
export default function useLibrary(limit) {
  const query = useAsync(projects.list);
  const [records, setRecords] = useState({});
  const cache = useRef(new Set());
  const [revision, setRevision] = useState(0);
  const [pending, setPending] = useState(false);
  function refresh(id) {
    cache.current.delete(id);
    setRevision((value) => value + 1);
  }
  const all = query.data ?? [];
  const ids = all.slice(0, limit).map(({ _id }) => _id).join(',');
  useEffect(() => {
    let stopped = false;
    let timer;
    const queue = ids ? ids.split(',').filter((id) => !cache.current.has(id)) : [];
    const polling = [];
    async function read(id) {
      try {
        const { presentations = [] } = await projects.get(id);
        if (stopped) return;
        setRecords((current) => ({ ...current, [id]: { presentations } }));
        if (presentations.some(busy)) polling.push(id);
        else cache.current.add(id);
      } catch (error) {
        if (!stopped) setRecords((current) => ({ ...current, [id]: { ...current[id], error } }));
      }
    }
    async function worker() {
      while (!stopped && queue.length) await read(queue.shift());
    }
    async function batch() {
      await Promise.all(Array.from({ length: 3 }, worker));
      if (stopped) return;
      setPending(false);
      if (polling.length) {
        queue.push(...polling.splice(0));
        timer = setTimeout(batch, 3000);
      }
    }
    setPending(!!queue.length);
    batch();
    return () => { stopped = true; clearTimeout(timer); };
  }, [ids, revision]);

  const loaded = all.slice(0, limit);
  const decks = loaded.flatMap((project) => (records[project._id]?.presentations || [])
    .map((deck) => ({ ...deck, project })));
  const missing = loaded.filter(({ _id }) => records[_id]?.error);
  return {
    query, all, decks, missing, refresh, records,
    loading: pending || loaded.some(({ _id }) => !records[_id]),
    remaining: Math.max(0, all.length - limit),
    pageSize,
  };
}
