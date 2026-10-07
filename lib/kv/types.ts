export interface KvSetOptions {
  ex?: number
  nx?: boolean
}

export interface KvStore {
  get(key: string): Promise<unknown>
  mget(keys: string[]): Promise<unknown[]>
  set(key: string, value: unknown, options?: KvSetOptions): Promise<boolean>
  del(key: string): Promise<void>
  sadd(key: string, member: string): Promise<void>
  srem(key: string, member: string): Promise<void>
  smembers(key: string): Promise<string[]>
  incr(key: string): Promise<number>
  expire(key: string, seconds: number): Promise<void>
  ttl(key: string): Promise<number>
}

type MemoryEntry = {
  value: unknown
  expiresAt: number | undefined
}

export class MemoryKvStore implements KvStore {
  private readonly data = new Map<string, MemoryEntry>()
  private readonly sets = new Map<string, Set<string>>()

  async get(key: string): Promise<unknown> {
    const entry = this.data.get(key)
    if (!entry) return null
    if (entry.expiresAt !== undefined && entry.expiresAt <= Date.now()) {
      this.data.delete(key)
      return null
    }
    return entry.value
  }

  async mget(keys: string[]): Promise<unknown[]> {
    return Promise.all(keys.map((key) => this.get(key)))
  }

  async set(key: string, value: unknown, options?: KvSetOptions): Promise<boolean> {
    if (options?.nx && this.data.has(key)) {
      const existing = await this.get(key)
      if (existing !== null) return false
    }
    const expiresAt =
      options?.ex !== undefined ? Date.now() + options.ex * 1000 : undefined
    this.data.set(key, { value, expiresAt })
    return true
  }

  async del(key: string): Promise<void> {
    this.data.delete(key)
    this.sets.delete(key)
  }

  async sadd(key: string, member: string): Promise<void> {
    const set = this.sets.get(key) ?? new Set<string>()
    set.add(member)
    this.sets.set(key, set)
  }

  async srem(key: string, member: string): Promise<void> {
    const set = this.sets.get(key)
    if (!set) return
    set.delete(member)
  }

  async smembers(key: string): Promise<string[]> {
    return [...(this.sets.get(key) ?? new Set<string>())]
  }

  async incr(key: string): Promise<number> {
    const current = await this.get(key)
    const next = typeof current === 'number' ? current + 1 : 1
    const ttl = await this.ttl(key)
    await this.set(key, next, ttl > 0 ? { ex: ttl } : undefined)
    return next
  }

  async expire(key: string, seconds: number): Promise<void> {
    const value = await this.get(key)
    if (value === null) return
    await this.set(key, value, { ex: seconds })
  }

  async ttl(key: string): Promise<number> {
    const entry = this.data.get(key)
    if (!entry) return -2
    if (entry.expiresAt === undefined) return -1
    return Math.max(0, Math.ceil((entry.expiresAt - Date.now()) / 1000))
  }

  clear(): void {
    this.data.clear()
    this.sets.clear()
  }
}
