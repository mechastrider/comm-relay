package store

// ChatAccount identifies one platform account in the private chat filter.
type ChatAccount struct {
	Platform string `json:"platform"`
	UserID   string `json:"user_id"`
	Name     string `json:"name"`
}

// ChatHidden reports the current filter for one platform identity.
func (s *Store) ChatHidden(platform, id string) (bool, error) {
	s.visibilityMu.Lock()
	defer s.visibilityMu.Unlock()
	if s.hiddenAccounts == nil {
		accounts, err := s.HiddenChatAccounts()
		if err != nil {
			return false, err
		}
		s.hiddenAccounts = make(map[[2]string]bool, len(accounts))
		for _, account := range accounts {
			s.hiddenAccounts[[2]string{account.Platform, account.UserID}] = true
		}
	}
	return s.hiddenAccounts[[2]string{platform, id}], nil
}

// SetChatHidden changes one identity and invalidates the ingest cache.
func (s *Store) SetChatHidden(account ChatAccount, hidden bool) error {
	s.visibilityMu.Lock()
	defer s.visibilityMu.Unlock()
	s.hiddenAccounts = nil
	if hidden {
		_, err := s.db.Exec("INSERT OR REPLACE INTO hidden_chat_accounts(platform,user_id,name) VALUES(?,?,?)", account.Platform, account.UserID, account.Name)
		return err
	}
	_, err := s.db.Exec("DELETE FROM hidden_chat_accounts WHERE platform=? AND user_id=?", account.Platform, account.UserID)
	return err
}

// HiddenChatAccounts lists the operator-managed filter.
func (s *Store) HiddenChatAccounts() ([]ChatAccount, error) {
	rows, err := s.db.Query("SELECT platform,user_id,name FROM hidden_chat_accounts ORDER BY name,platform,user_id")
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	accounts := []ChatAccount{}
	for rows.Next() {
		var account ChatAccount
		if err := rows.Scan(&account.Platform, &account.UserID, &account.Name); err != nil {
			return nil, err
		}
		accounts = append(accounts, account)
	}
	return accounts, rows.Err()
}
