# Persistence Schema

## Profile and transfer

Store optional dictionaries and articles arrays under ai_messages. IDs remain stable across renames. Articles reference dictionary_id. Existing profiles load an empty catalog. V2 stores each definition under dictionaries/ and each article under articles/. Enabled is portable. Job dialogue snapshots are private runtime history.
