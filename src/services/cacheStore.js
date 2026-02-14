const queryCache = new Map()

const stableSerialize = (value) => {
  if (value == null) return String(value)

  const valueType = typeof value
  if (valueType === 'string' || valueType === 'number' || valueType === 'boolean') {
    return JSON.stringify(value)
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stableSerialize(item)).join(',')}]`
  }

  if (valueType === 'object') {
    const keys = Object.keys(value).sort()
    const entries = keys.map((key) => `${JSON.stringify(key)}:${stableSerialize(value[key])}`)
    return `{${entries.join(',')}}`
  }

  return JSON.stringify(String(value))
}

const cloneValue = (value) => {
  if (typeof structuredClone === 'function') {
    return structuredClone(value)
  }

  return JSON.parse(JSON.stringify(value))
}

export const buildCacheKey = (namespace, params = null) => {
  if (params == null) return namespace
  return `${namespace}:${stableSerialize(params)}`
}

export const getCachedValue = (key) => {
  const entry = queryCache.get(key)
  if (!entry) return null

  return cloneValue(entry.value)
}

export const setCachedValue = (key, value) => {
  queryCache.set(key, { value: cloneValue(value), createdAt: Date.now() })
}

export const getOrSetCache = async (key, loader) => {
  const cached = getCachedValue(key)
  if (cached != null) return cached

  const freshValue = await loader()
  setCachedValue(key, freshValue)
  return cloneValue(freshValue)
}

export const invalidateCacheByPrefix = (prefix) => {
  for (const key of queryCache.keys()) {
    if (key === prefix || key.startsWith(`${prefix}:`)) {
      queryCache.delete(key)
    }
  }
}

export const clearServiceCache = () => {
  queryCache.clear()
}
