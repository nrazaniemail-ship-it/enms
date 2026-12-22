const DB_NAME = 'pishran_store'
const STORE_NAME = 'kv'
const PREFIX = 'pishran_'

type StoreRecord = { key: string; value: unknown }

let dbPromise: Promise<IDBDatabase | null> | null = null
let fallbackUpdateQueue: Promise<unknown> = Promise.resolve()

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const request = indexedDB.open(DB_NAME, 1)
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(STORE_NAME)) {
            request.result.createObjectStore(STORE_NAME, { keyPath: 'key' })
          }
        }
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => resolve(null)
        request.onblocked = () => resolve(null)
      } catch {
        resolve(null)
      }
    })
  }
  return dbPromise
}

async function runTransaction<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T | undefined> {
  const db = await openDatabase()
  if (!db) return undefined
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode)
    const request = operation(tx.objectStore(STORE_NAME))
    let result: T | undefined
    request.onsuccess = () => { result = request.result }
    tx.oncomplete = () => resolve(result)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error ?? new Error('Storage transaction aborted'))
  })
}

/** Keys that belong to this device only (accounts, sessions) and are never backed up or restored. */
export function isDeviceLocalKey(key: string): boolean {
  return key.startsWith('admin:')
}

function localKey(key: string) {
  return PREFIX + key
}

function readFallback<T>(key: string): T | undefined {
  try {
    const raw = localStorage.getItem(localKey(key))
    return raw === null ? undefined : JSON.parse(raw) as T
  } catch {
    return undefined
  }
}

function writeFallback(key: string, value: unknown) {
  localStorage.setItem(localKey(key), JSON.stringify(value))
}

export const localStore = {
  async get<T>(key: string): Promise<T | undefined> {
    try {
      const record = await runTransaction<StoreRecord>('readonly', store => store.get(key))
      if (record) return record.value as T
    } catch {
      // Fall through to the browser-local fallback.
    }
    return readFallback<T>(key)
  },

  async update<T>(key: string, updater: (current: T | undefined) => T): Promise<T> {
    const db = await openDatabase()
    if (db) {
      return new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite')
        const store = tx.objectStore(STORE_NAME)
        const request = store.get(key)
        let nextValue: T | undefined
        request.onsuccess = () => {
          try {
            nextValue = updater((request.result as StoreRecord | undefined)?.value as T | undefined)
            store.put({ key, value: nextValue })
          } catch (error) {
            try { tx.abort() } catch { /* transaction may already be inactive */ }
            reject(error)
          }
        }
        request.onerror = () => reject(request.error ?? new Error('Storage read failed'))
        tx.oncomplete = () => resolve(nextValue as T)
        tx.onerror = () => reject(tx.error ?? new Error('Storage update failed'))
        tx.onabort = () => reject(tx.error ?? new Error('Storage update aborted'))
      })
    }
    const operation = fallbackUpdateQueue.then(() => {
      const nextValue = updater(readFallback<T>(key))
      writeFallback(key, nextValue)
      return nextValue
    })
    fallbackUpdateQueue = operation.then(() => undefined, () => undefined)
    return operation
  },

  async set<T>(key: string, value: T): Promise<void> {
    const db = await openDatabase()
    if (db) {
      try {
        await runTransaction('readwrite', store => store.put({ key, value }))
      } catch {
        writeFallback(key, value)
      }
    } else {
      writeFallback(key, value)
    }
    // Settings and the MOD-10 project index are mirrored so workspace cards
    // remain recoverable if IndexedDB is unavailable or is reset by the browser.
    if (key.startsWith('settings:') || key === 'mod10-ranking-projects:v1') writeFallback(key, value)
  },

  async remove(key: string): Promise<void> {
    try { await runTransaction('readwrite', store => store.delete(key)) } catch { /* local fallback below */ }
    try { localStorage.removeItem(localKey(key)) } catch { /* storage may be disabled */ }
  },

  async list(prefix = ''): Promise<StoreRecord[]> {
    const db = await openDatabase()
    if (db) {
      try {
        const records = await runTransaction<StoreRecord[]>('readonly', store => store.getAll())
        if (records) return records.filter(record => record.key.startsWith(prefix))
      } catch { /* local fallback below */ }
    }
    const records: StoreRecord[] = []
    try {
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i)
        if (key?.startsWith(PREFIX)) {
          const name = key.slice(PREFIX.length)
          if (name.startsWith(prefix)) {
            const value = readFallback(name)
            if (value !== undefined) records.push({ key: name, value })
          }
        }
      }
    } catch { /* storage may be disabled */ }
    return records
  },

  async exportAll(): Promise<{ schema: number; exportedAt: string; records: StoreRecord[] }> {
    // Accounts (admin:*) hold password hashes and the access mode; they never leave the device in a backup.
    return { schema: 1, exportedAt: new Date().toISOString(), records: (await this.list()).filter(record => !isDeviceLocalKey(record.key)) }
  },

  async importAll(backup: { schema?: number; records?: StoreRecord[] }): Promise<number> {
    if (!backup || !Array.isArray(backup.records)) throw new Error('ساختار فایل پشتیبان معتبر نیست')
    return this.replaceAll(backup.records)
  },

  async replaceAll(incomingRecords: StoreRecord[]): Promise<number> {
    if (!Array.isArray(incomingRecords)) throw new Error('فایل پشتیبان نامعتبر است')
    const seen = new Set<string>()
    for (const record of incomingRecords) {
      if (!record || typeof record.key !== 'string' || !record.key.trim() || record.key.length > 240 || seen.has(record.key)) {
        throw new Error('ساختار رکوردهای فایل پشتیبان معتبر نیست')
      }
      seen.add(record.key)
    }
    // A restore must neither erase the accounts on this device nor let a file plant one:
    // incoming admin:* records are ignored and the existing ones are kept as they are.
    const keptLocal = (await this.list()).filter(record => isDeviceLocalKey(record.key))
    const records = [...incomingRecords.filter(record => !isDeviceLocalKey(record.key)), ...keptLocal]
    const db = await openDatabase()
    if (db) {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite')
        const store = tx.objectStore(STORE_NAME)
        store.clear()
        for (const record of records) store.put({ key: record.key, value: record.value })
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
        tx.onabort = () => reject(tx.error ?? new Error('بازیابی اطلاعات متوقف شد'))
      })
    }
    try {
      for (let i = localStorage.length - 1; i >= 0; i -= 1) {
        const key = localStorage.key(i)
        if (key?.startsWith(PREFIX)) localStorage.removeItem(key)
      }
      for (const record of records) writeFallback(record.key, record.value)
    } catch (error) {
      if (!db) throw new Error('ذخیره‌سازی محلی در دسترس نیست')
      // IndexedDB is authoritative when available; fallback mirroring may be unavailable.
    }
    return records.length
  },

  async info(): Promise<{ backend: 'IndexedDB' | 'localStorage'; items: number }> {
    const db = await openDatabase()
    return { backend: db ? 'IndexedDB' : 'localStorage', items: (await this.list()).length }
  }
}
