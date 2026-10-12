// Package migrations встраивает SQL-миграции в бинарник сервера,
// чтобы схема БД применялась при запуске без отдельных файлов рядом.
package migrations

import "embed"

//go:embed *.sql
var FS embed.FS
