import React, { useState } from "react";
import Constants from "expo-constants";

import { useSession } from "../../lib/session";
import { countSheets } from "../../lib/sheetInfo";
import useSheets from "../../lib/useSheets";
import { EDITOR_SHORTCUTS } from "../components/editorKeys";
import AccountScreenView from "../views/AccountScreenView";

/**
 * Cuenta y ajustes: datos del usuario, atajos del editor y cerrar sesión.
 * (Antes era el menú de usuario de la cabecera.)
 */
export default function AccountScreen() {
  const { email, signOut } = useSession();
  const { sheets } = useSheets();
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  return (
    <AccountScreenView
      email={email}
      counts={countSheets(sheets)}
      shortcuts={EDITOR_SHORTCUTS}
      shortcutsOpen={shortcutsOpen}
      onOpenShortcuts={() => setShortcutsOpen(true)}
      onCloseShortcuts={() => setShortcutsOpen(false)}
      onSignOut={signOut}
      version={Constants.expoConfig?.version}
    />
  );
}
