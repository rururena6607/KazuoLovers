import { useCallback, useEffect, useMemo, useState } from 'react'
import type { AnyRecord, RecordPart, RecordRepository, SetRecords } from '../../contracts/index.ts'
import { overlay, prune, type LocalChanges, type LocalParts } from './localRecords.ts'

// 試合の記録の購読と、保存・削除。保存した記録は通知を待たずに画面へ出す（localRecords.ts）。

export function useMatchRecords(
  repo: RecordRepository,
  matchId: string,
  onError: (e: unknown) => void,
) {
  const [remote, setRemote] = useState<SetRecords[]>([])
  const [{ local, parts }, setChanges] = useState<{ local: LocalChanges; parts: LocalParts }>({
    local: new Map(),
    parts: new Map(),
  })

  useEffect(
    () =>
      repo.subscribe(matchId, (sets) => {
        setRemote(sets)
        setChanges((c) => ({ ...c, local: prune(c.local, sets, c.parts) }))
      }),
    [repo, matchId],
  )

  const sets = useMemo(() => overlay(remote, local, parts), [remote, local, parts])

  /** 失敗したら、画面に出した変更を戻す */
  const undoLocal = useCallback((id: string) => {
    setChanges((c) => {
      const next = new Map(c.local)
      next.delete(id)
      return { ...c, local: next }
    })
  }, [])

  const save = useCallback(
    (rec: AnyRecord, part?: RecordPart) => {
      setChanges((c) => {
        const next = new Map(c.parts)
        // この端末で作って通知がまだの1本は、係の項目だけを足しても全体のまま重ねる
        const whole = c.local.has(rec.clientId) && !c.parts.has(rec.clientId)
        if (part && !whole) next.set(rec.clientId, part)
        else next.delete(rec.clientId)
        return { local: new Map(c.local).set(rec.clientId, rec), parts: next }
      })
      repo.save(rec, part).catch((e: unknown) => {
        undoLocal(rec.clientId)
        onError(e)
      })
    },
    [repo, onError, undoLocal],
  )

  const remove = useCallback(
    (clientId: string) => {
      setChanges((c) => ({ ...c, local: new Map(c.local).set(clientId, null) }))
      repo.remove(clientId).catch((e: unknown) => {
        undoLocal(clientId)
        onError(e)
      })
    },
    [repo, onError, undoLocal],
  )

  return { sets, save, remove }
}
