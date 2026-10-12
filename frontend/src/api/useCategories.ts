import { useEffect, useState } from 'react'
import type { Category } from '../types'
import { ApiError, listCategories } from './index'

// Категории нужны почти каждой странице с заявками: загружаем их здесь, вместе с ошибкой.
export function useCategories() {
  const [categories, setCategories] = useState<Category[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    listCategories()
      .then(setCategories)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Не удалось загрузить категории'))
  }, [])

  return { categories, error }
}
