package tickets

import (
	"context"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Stats struct {
	Total      int64 `json:"total"`
	New        int64 `json:"new"`
	InProgress int64 `json:"inProgress"`
	Done       int64 `json:"done"`
	Closed     int64 `json:"closed"`
	High       int64 `json:"high"`
	Critical   int64 `json:"critical"`
}

// Один запрос даёт согласованный снимок всех семи показателей, в том числе нули для пустой базы.
func GetStats(ctx context.Context, db *pgxpool.Pool) (Stats, error) {
	var s Stats
	err := db.QueryRow(ctx, `SELECT count(*),
 count(*) FILTER (WHERE status='new'), count(*) FILTER (WHERE status='in_progress'),
 count(*) FILTER (WHERE status='done'), count(*) FILTER (WHERE status='closed'),
 count(*) FILTER (WHERE priority='high'), count(*) FILTER (WHERE priority='critical') FROM tickets`).Scan(
		&s.Total, &s.New, &s.InProgress, &s.Done, &s.Closed, &s.High, &s.Critical)
	return s, err
}
