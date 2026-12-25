package contentpack

import (
	"github.com/mechastrider/comm-relay/internal/store"
)

// Visit selected prerequisites first. Cycles terminate here and are diagnosed
// by the catalog validator or as unresolved dependencies on transfer.
func transferOrder(wanted map[key]bool, src records) []key {
	seen := map[key]bool{}
	var keys []key
	var visit func(key)
	visit = func(k key) {
		if seen[k] || !wanted[k] {
			return
		}
		seen[k] = true
		if k.Section == "achievements" {
			for _, dep := range dependencies(src[k]) {
				if dep.Section == "achievements" {
					visit(dep)
				}
			}
		}
		keys = append(keys, k)
	}
	for _, k := range orderedKeys(wanted) {
		visit(k)
	}
	return keys
}

// Keep independent imports independent, but never commit only part of a chain.
func commitAchievementGroups(db *store.Store, src, effective records, staged map[key]store.AchievementChange, rows []Row) []key {
	edges := map[key][]key{}
	indices := map[key]int{}
	for i, r := range rows {
		if r.Section != "achievements" {
			continue
		}
		k := key{r.Section, r.ID}
		indices[k] = i
	}
	// Existing and unselected collections can link otherwise separate changes.
	for k, record := range effective {
		if k.Section != "achievements" {
			continue
		}
		for _, dep := range dependencies(record) {
			if dep.Section == "achievements" {
				edges[k] = append(edges[k], dep)
				edges[dep] = append(edges[dep], k)
			}
		}
	}
	for k, n := range indices {
		if rows[n].Action != "invalid" && rows[n].Action != "conflict" {
			continue
		}
		for _, dep := range dependencies(src[k]) {
			if dep.Section == "achievements" {
				edges[k] = append(edges[k], dep)
				edges[dep] = append(edges[dep], k)
			}
		}
	}
	var saved []key
	seen := map[key]bool{}
	for _, r := range rows {
		root := key{r.Section, r.ID}
		if _, ok := staged[root]; !ok || seen[root] {
			continue
		}
		group := []key{root}
		seen[root] = true
		var pending []key
		var changes []store.AchievementChange
		var reason string
		for i := 0; i < len(group); i++ {
			k := group[i]
			if change, ok := staged[k]; ok {
				changes = append(changes, change)
				pending = append(pending, k)
			}
			if n, ok := indices[k]; ok && (rows[n].Action == "conflict" || rows[n].Action == "invalid") {
				reason = "unresolved dependency " + k.String()
			}
			for _, next := range edges[k] {
				if !seen[next] {
					seen[next] = true
					group = append(group, next)
				}
			}
		}
		if reason == "" {
			if err := db.SaveAchievements(changes); err != nil {
				reason = err.Error()
			}
		}
		if reason == "" {
			saved = append(saved, pending...)
			continue
		}
		for _, k := range pending {
			row := &rows[indices[k]]
			row.Action, row.Reason = "conflict", reason
		}
	}
	return saved
}
