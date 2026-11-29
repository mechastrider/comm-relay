## Decisions
Read the roster once per join. Associate portraits by upstream user ID and accept only GoodGame avatar filenames. Look up unknown authors asynchronously with bounded concurrency, deduplication and temporary negative caching. Scope metadata and cancellation to the connection.
