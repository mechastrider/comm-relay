## Platform contract

Only local /ws connections may send ai_player events. Register active players, bind their acknowledgements to that connection and job_id and drop the connection from pending sets when monitoring stops. On started, allow the measured duration plus five seconds. Before start, allow for the banner hold. Ignore duplicates and late acknowledgements. Never wait for previews.
