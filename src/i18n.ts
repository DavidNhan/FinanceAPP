export type Language = 'en' | 'de'
function savedLanguage(): Language {
  try { return localStorage.getItem('ledger-language') === 'de' ? 'de' : 'en' } catch { return 'en' }
}
export const language = savedLanguage()
export const locale = language === 'de' ? 'de-CH' : (typeof navigator !== 'undefined' && navigator.language.startsWith('en') ? navigator.language : 'en-GB')
export function setLanguage(value: Language) {
  localStorage.setItem('ledger-language', value)
  window.location.reload()
}

export const german: Record<string, string> = Object.fromEntries(`
Actions|Aktionen
Actual net|Tatsächlicher Saldo
Add expense|Ausgabe hinzufügen
Add income|Einnahme hinzufügen
Add or reactivate a matching category from Categories.|Eine passende Kategorie unter Kategorien hinzufügen oder reaktivieren.
All categories|Alle Kategorien
All types|Alle Arten
Amount|Betrag
Amount (|Betrag (
Applies to|Gilt für
Archive|Archivieren
Archived|Archiviert
Back up current ledger|Aktuelles Kassenbuch sichern
Backup downloaded.|Sicherung heruntergeladen.
Backup restored.|Sicherung wiederhergestellt.
Backups|Sicherungen
Backups contain your full ledger in an unencrypted JSON file.|Sicherungen enthalten das gesamte Kassenbuch als unverschlüsselte JSON-Datei.
Browse and edit the entries in your ledger.|Buchungen im Kassenbuch durchsuchen und bearbeiten.
Browser storage|Browserspeicher
Browser storage is full. Export a backup before freeing space.|Der Browserspeicher ist voll. Vor dem Freigeben von Speicher eine Sicherung exportieren.
Budget|Budget
Budget limits|Budgetlimits
Budget month|Budgetmonat
Cancel|Abbrechen
Cash flow by month|Geldfluss pro Monat
Categories|Kategorien
Category|Kategorie
Category added.|Kategorie hinzugefügt.
Category archived.|Kategorie archiviert.
Category budgets|Kategoriebudgets
Category reactivated.|Kategorie reaktiviert.
Category renamed.|Kategorie umbenannt.
Change the filters to find other entries.|Filter ändern, um weitere Buchungen zu finden.
Changes unrecorded occurrences only. Shorter months use their last day.|Ändert nur ungebuchte Termine. Kürzere Monate verwenden ihren letzten Tag.
Check the server again|Server erneut prüfen
Checking your encrypted ledger…|Verschlüsseltes Kassenbuch wird geprüft…
Choose a backup under 128 MB.|Eine Sicherung unter 128 MB auswählen.
Choose a category|Kategorie auswählen
Choose a currency|Währung auswählen
Choose a period|Zeitraum auswählen
Choose a separate passphrase. Your browser uses it to encrypt the ledger before saving it to the server.|Eine separate Passphrase wählen. Der Browser verschlüsselt damit das Kassenbuch vor dem Speichern auf dem Server.
Choose a spending category|Ausgabenkategorie auswählen
Choose backup file|Sicherungsdatei auswählen
Choose the currency you use for most of your spending and earnings.|Die Währung wählen, die für die meisten Einnahmen und Ausgaben verwendet wird.
Choose transaction|Buchung auswählen
Clear filters|Filter zurücksetzen
Close dialog|Dialog schliessen
Common currencies|Häufige Währungen
Confirm deletion|Löschen bestätigen
Confirm passphrase|Passphrase bestätigen
Confirm removal|Entfernen bestätigen
Confirm transaction deletion|Löschen der Buchung bestätigen
Connecting…|Verbindung wird hergestellt…
Continue with draft|Mit Entwurf fortfahren
Copy the older ledger on this browser|Älteres Kassenbuch aus diesem Browser kopieren
Create a ledger|Kassenbuch erstellen
Create ledger|Kassenbuch erstellen
Create private ledger|Privates Kassenbuch erstellen
Currency|Währung
Currency updated.|Währung aktualisiert.
Current limit for this month ·|Aktuelles Limit für diesen Monat ·
Current saved entry ·|Aktuell gespeicherte Buchung ·
Data stays in this browser|Daten bleiben in diesem Browser
Date|Datum
Date range|Datumsbereich
Delete|Löschen
Delete all data|Alle Daten löschen
Delete all ledger data?|Alle Daten des Kassenbuchs löschen?
Delete this transaction and remove it from your reports?|Diese Buchung löschen und aus den Berichten entfernen?
Delete transactions, categories, planned items, and budget limits.|Buchungen, Kategorien, geplante Posten und Budgetlimits löschen.
Description|Beschreibung
Description, note, category|Beschreibung, Notiz, Kategorie
Dismiss message|Meldung schliessen
Download a backup first if you want to recover these records.|Zuerst eine Sicherung herunterladen, um diese Daten später wiederherstellen zu können.
Download a backup to move your ledger to another device or recover it if browser data is cleared.|Eine Sicherung herunterladen, um das Kassenbuch auf ein anderes Gerät zu übertragen oder gelöschte Browserdaten wiederherzustellen.
Download backup|Sicherung herunterladen
Due|Fällig
Edit|Bearbeiten
Edit planned item|Geplanten Posten bearbeiten
Edit transaction|Buchung bearbeiten
Encrypted server storage|Verschlüsselter Serverspeicher
Enter your ledger passphrase to open your synced budget.|Passphrase eingeben, um das synchronisierte Budget zu öffnen.
Existing transaction|Bestehende Buchung
Expense|Ausgabe
Final month|Letzter Monat
First date|Erstes Datum
Formatting locale ·|Zahlen- und Datumsformat ·
From|Von
Have entries from the original version? Open the browser ledger and download a backup from Settings.|Buchungen aus der ursprünglichen Version? Das Browser-Kassenbuch öffnen und unter Einstellungen eine Sicherung herunterladen.
Income|Einnahmen
Income categories|Einnahmenkategorien
Item|Posten
Keep a backup in a protected location in case you clear site data or change browsers.|Eine Sicherung an einem geschützten Ort aufbewahren, falls Websitedaten gelöscht werden oder der Browser gewechselt wird.
Ledger currency|Währung des Kassenbuchs
Ledger passphrase|Passphrase des Kassenbuchs
Ledger reset.|Kassenbuch zurückgesetzt.
Left in plan|Im Plan verbleibend
Limit|Limit
Limit (|Limit (
Link this plan to money you already recorded.|Diesen Plan mit einer bereits erfassten Buchung verknüpfen.
Link transaction|Buchung verknüpfen
Local storage|Lokaler Speicher
Lock ledger|Kassenbuch sperren
Main navigation|Hauptnavigation
Manage your currency, browser storage, and backups.|Sprache, Excel-Export, Währung, Browserspeicher und Sicherungen verwalten.
Match existing|Bestehende zuordnen
Month|Monat
Monthly breakdown|Monatsübersicht
Monthly payment day|Monatlicher Zahlungstag
Name|Name
Net cash flow|Nettogeldfluss
New category|Neue Kategorie
Next|Weiter
No|Keine
No category budgets yet|Noch keine Kategoriebudgets
No items scheduled for this period|Keine Posten für diesen Zeitraum geplant
No matching transactions|Keine passenden Buchungen
No planned items yet|Noch keine geplanten Posten
No transactions in this period|Keine Buchungen in diesem Zeitraum
No transactions yet|Noch keine Buchungen
Note|Notiz
Nothing to record for this period|Für diesen Zeitraum ist nichts zu buchen
Open browser ledger to export|Browser-Kassenbuch zum Exportieren öffnen
Open private synced Ledger|Privates synchronisiertes Kassenbuch öffnen
Open this address on another computer, sign in, and unlock the same ledger with your passphrase.|Diese Adresse auf einem anderen Computer öffnen, anmelden und dasselbe Kassenbuch mit der Passphrase entsperren.
Open your private ledger to save and sync your budget across computers.|Das private Kassenbuch öffnen, um das Budget zu speichern und zwischen Computern zu synchronisieren.
Opening your ledger…|Kassenbuch wird geöffnet…
Organize the income and spending in your reports.|Einnahmen und Ausgaben in Berichten organisieren.
Other supported currencies|Weitere unterstützte Währungen
Over limit|Über dem Limit
Over limit in at least one month|In mindestens einem Monat über dem Limit
Pending planned items|Offene geplante Posten
Period transactions|Buchungen im Zeitraum
Personal budget planner|Persönlicher Budgetplaner
Personal ledger|Persönliches Kassenbuch
Plan|Plan
Plan expense|Ausgabe planen
Plan income|Einnahme planen
Plan what’s coming in and compare it with what you actually spend.|Einnahmen planen und mit den tatsächlichen Ausgaben vergleichen.
Planned income|Geplante Einnahmen
Planned item added.|Geplanter Posten hinzugefügt.
Planned item included again.|Geplanter Posten wieder aufgenommen.
Planned item removed.|Geplanter Posten entfernt.
Planned item skipped for this month.|Geplanter Posten für diesen Monat übersprungen.
Planned item updated.|Geplanter Posten aktualisiert.
Planned items|Geplante Posten
Planned spending|Geplante Ausgaben
Possible match|Mögliche Übereinstimmung
Previous|Zurück
Private ledger|Privates Kassenbuch
Private server sync|Private Serversynchronisierung
Reactivate|Reaktivieren
Received|Erhalten
Record|Buchen
Record all due|Alle fälligen buchen
Record due items when the money has actually moved.|Fällige Posten buchen, sobald die Zahlung erfolgt ist.
Record this transaction and add it to future budgets.|Diese Buchung erfassen und in zukünftige Budgets aufnehmen.
Recorded|Gebucht
Remaining|Verbleibend
Remove|Entfernen
Remove limit|Limit entfernen
Remove this item from your budget plan?|Diesen Posten aus dem Budgetplan entfernen?
Remove this limit setting? An earlier monthly limit may apply again.|Dieses Limit entfernen? Ein früheres monatliches Limit kann wieder gelten.
Rename|Umbenennen
Rename category|Kategorie umbenennen
Reopen the form to use the ledger’s new currency.|Formular erneut öffnen, um die neue Währung zu verwenden.
Reopen this form to use the ledger’s new currency.|Formular erneut öffnen, um die neue Währung zu verwenden.
Repeat|Wiederholung
Repeat monthly|Monatlich wiederholen
Report interval|Berichtsintervall
Request persistent storage|Dauerhaften Speicher anfordern
Reset ledger|Kassenbuch zurücksetzen
Restore a backup|Sicherung wiederherstellen
Restore ledger|Kassenbuch wiederherstellen
Restoring replaces all existing transactions, categories, plans, and currency settings.|Die Wiederherstellung ersetzt alle bestehenden Buchungen, Kategorien, Pläne und Währungseinstellungen.
Retry storage|Speicher erneut versuchen
Review the ledger you are about to restore.|Das wiederherzustellende Kassenbuch überprüfen.
Save category|Kategorie speichern
Save currency|Währung speichern
Save limit|Limit speichern
Save planned item|Geplanten Posten speichern
Save transaction|Buchung speichern
Saving…|Wird gespeichert…
Scheduled|Geplant
Scheduled for this|Geplant für diesen
Search|Suchen
See what’s committed, what you’ve spent, and how much remains.|Geplante und tatsächliche Ausgaben sowie das verbleibende Budget ansehen.
Set limit|Limit festlegen
Set limits for flexible spending such as groceries or dining.|Limits für variable Ausgaben wie Lebensmittel oder Restaurantbesuche festlegen.
Set spending limit|Ausgabenlimit festlegen
Set up salary, bills, and occasional costs in advance.|Lohn, Rechnungen und gelegentliche Kosten im Voraus planen.
Set up your ledger|Kassenbuch einrichten
Settings|Einstellungen
Show more items|Weitere Posten anzeigen
Show report|Bericht anzeigen
Sign in with ChatGPT|Mit ChatGPT anmelden
Skip|Überspringen
Skip to content|Zum Inhalt springen
Skipped|Übersprungen
Spending|Ausgaben
Spending categories|Ausgabenkategorien
Spending limit removed.|Ausgabenlimit entfernt.
Spending limit saved.|Ausgabenlimit gespeichert.
Spent|Ausgegeben
Start with your regular pay, rent, or subscriptions.|Mit regelmässigem Lohn, Miete oder Abonnements beginnen.
Status|Status
Stored in this browser|In diesem Browser gespeichert
The category list changed. Review your name before saving.|Die Kategorienliste hat sich geändert. Namen vor dem Speichern prüfen.
The currency is locked while the ledger contains transactions or budget plans.|Die Währung ist gesperrt, solange Buchungen oder Budgetpläne vorhanden sind.
The end date must be on or after the start date.|Das Enddatum darf nicht vor dem Startdatum liegen.
The ledger changed. Close this confirmation and review it again.|Das Kassenbuch hat sich geändert. Bestätigung schliessen und erneut prüfen.
The ledger changed. Close this preview and choose the backup again.|Das Kassenbuch hat sich geändert. Vorschau schliessen und Sicherung erneut auswählen.
The ledger changed. Reopen this match to review the current entries.|Das Kassenbuch hat sich geändert. Zuordnung erneut öffnen, um aktuelle Buchungen zu prüfen.
The ledger changed. Your draft is still here.|Das Kassenbuch hat sich geändert. Der Entwurf ist weiterhin vorhanden.
The ledger currency changed. Reopen the form to enter amounts in|Die Währung hat sich geändert. Formular erneut öffnen für Beträge in
The limit includes any scheduled expenses in the category.|Das Limit schliesst geplante Ausgaben dieser Kategorie ein.
The operation failed. Please try again.|Der Vorgang ist fehlgeschlagen. Bitte erneut versuchen.
The passphrases do not match.|Die Passphrasen stimmen nicht überein.
This and following months|Dieser und folgende Monate
This browser blocked local storage. Allow site storage and try again.|Der Browser blockiert lokalen Speicher. Websitespeicher erlauben und erneut versuchen.
This browser did not grant persistent storage. Keep regular backups.|Der Browser hat keinen dauerhaften Speicher gewährt. Regelmässig Sicherungen erstellen.
This browser granted persistent storage.|Der Browser hat dauerhaften Speicher gewährt.
This browser has no older ledger at this address. Choose Restore a backup to import from another address.|Unter dieser Adresse gibt es kein älteres Kassenbuch. Zum Importieren von einer anderen Adresse eine Sicherung wiederherstellen.
This copy saves to this browser.|Diese Version speichert in diesem Browser.
This month only|Nur dieser Monat
This transaction was removed in another tab.|Diese Buchung wurde in einem anderen Tab gelöscht.
Through|Bis
To change the terms, set a final month and create a new item for the following month.|Der Zahlungstag bleibt änderbar. Für andere Bedingungen einen letzten Monat setzen und ab dem Folgemonat einen neuen Posten erstellen.
Today|Heute
Totals across all 12 months.|Summen aller 12 Monate.
Transaction|Buchung
Transaction added and monthly plan created.|Buchung hinzugefügt und Monatsplan erstellt.
Transaction added.|Buchung hinzugefügt.
Transaction deleted.|Buchung gelöscht.
Transaction ledger|Buchungsübersicht
Transaction linked.|Buchung verknüpft.
Transaction updated.|Buchung aktualisiert.
Transactions|Buchungen
Type|Art
Uncategorized|Ohne Kategorie
Undo skip|Überspringen rückgängig machen
Undo skip for|Überspringen rückgängig machen für
Unlock ledger|Kassenbuch entsperren
Upcoming|Anstehend
Use at least 12 characters and save the passphrase somewhere safe. You’ll need it on each device, and it can’t be recovered.|Mindestens 12 Zeichen verwenden und die Passphrase sicher aufbewahren. Sie wird auf jedem Gerät benötigt und kann nicht wiederhergestellt werden.
View entry|Buchung ansehen
View planned items|Geplante Posten ansehen
View transactions|Buchungen ansehen
Year|Jahr
Year at a glance|Jahresübersicht
Your ledger changed. Review the draft before saving.|Das Kassenbuch hat sich geändert. Entwurf vor dem Speichern prüfen.
Your ledger changed. Review the draft limit before saving.|Das Kassenbuch hat sich geändert. Limitentwurf vor dem Speichern prüfen.
Your ledger is ready.|Das Kassenbuch ist bereit.
Your older ledger was copied to the private server.|Das ältere Kassenbuch wurde auf den privaten Server kopiert.
Your planned income and expenses|Geplante Einnahmen und Ausgaben
categories yet.|Kategorien vorhanden.
due in this period|in diesem Zeitraum fällig
ledger|Kassenbuch
months capped|Monate mit Limit
of|von
to|bis
(optional)|(optional)
 (archived)| (archiviert)
 · Linked to a planned item| · Mit einem geplanten Posten verknüpft
Monthly|Monatlich
Yearly|Jährlich
One time|Einmalig
Adjustment|Erstattung
month|Monat
year|Jahr
income|Einnahmen
spending|Ausgaben
Language|Sprache
Excel export|Excel-Export
Download Excel|Excel herunterladen
Planning through year|Planung bis Jahr
Excel downloaded.|Excel-Datei heruntergeladen.
One sheet per year from 2027, with editable monthly tables, formulas, and charts. All recorded history is included.|Ein Blatt pro Jahr ab 2027 mit bearbeitbaren Monatstabellen, Formeln und Diagrammen. Alle bisherigen Buchungen sind enthalten.
Choose a monthly payment day between 1 and 31.|Einen monatlichen Zahlungstag zwischen 1 und 31 wählen.
Choose an export year between 2027 and 2100.|Ein Exportjahr zwischen 2027 und 2100 wählen.
Previous month|Vorheriger Monat
Previous year|Vorheriges Jahr
Next month|Nächster Monat
Next year|Nächstes Jahr
View {0} {1} report|Bericht für {0} {1} anzeigen
Edit {0} plan|Plan {0} bearbeiten
Match {0}|{0} zuordnen
Set spending limit for {0}|Ausgabenlimit für {0} festlegen
{0} transactions recorded.|{0} Buchungen erfasst.
Choose income or expense.|Einnahme oder Ausgabe wählen.
Use between 1 and 100 characters for the planned item name.|Für den Namen des geplanten Postens 1 bis 100 Zeichen verwenden.
Choose a repeat interval.|Ein Wiederholungsintervall wählen.
Choose a final month on or after the first occurrence, or clear the final month.|Einen letzten Monat ab dem ersten Termin wählen oder das Feld leeren.
Choose a valid month and budget interval.|Einen gültigen Monat und ein Budgetintervall wählen.
Enter a valid budget limit.|Ein gültiges Budgetlimit eingeben.
Choose an available spending category.|Eine verfügbare Ausgabenkategorie wählen.
Enter a valid transaction date.|Ein gültiges Buchungsdatum eingeben.
Choose a transaction type.|Eine Buchungsart wählen.
Enter a valid positive amount.|Einen gültigen positiven Betrag eingeben.
Choose an available category for this transaction type.|Eine verfügbare Kategorie für diese Buchungsart wählen.
Use 100 characters or fewer for the description.|Höchstens 100 Zeichen für die Beschreibung verwenden.
Use 500 characters or fewer for the note.|Höchstens 500 Zeichen für die Notiz verwenden.
Use between 1 and 50 characters for the category name.|Für den Kategorienamen 1 bis 50 Zeichen verwenden.
Choose a category type.|Eine Kategorieart wählen.
A category with that name already exists for this type.|Eine Kategorie mit diesem Namen und dieser Art existiert bereits.
Choose a supported currency.|Eine unterstützte Währung wählen.
Currency is locked while the ledger has transactions or budget plans.|Die Währung ist gesperrt, solange Buchungen oder Budgetpläne vorhanden sind.
Choose a ledger currency first.|Zuerst die Währung des Kassenbuchs wählen.
This transaction has already been deleted.|Diese Buchung wurde bereits gelöscht.
The type of a linked transaction is fixed.|Die Art einer verknüpften Buchung ist festgelegt.
The ledger has reached its transaction limit.|Die maximale Anzahl Buchungen ist erreicht.
The ledger has reached its planned item limit.|Die maximale Anzahl geplanter Posten ist erreicht.
This planned item is no longer available.|Dieser geplante Posten ist nicht mehr verfügbar.
The type of an existing plan is fixed.|Die Art eines bestehenden Plans ist festgelegt.
Set a final month and create a new item to change the amount, category, or schedule of a recorded plan.|Einen letzten Monat setzen und einen neuen Posten erstellen, um Betrag, Kategorie oder Beginn eines gebuchten Plans zu ändern.
The final month must include every occurrence already recorded.|Der letzte Monat muss alle bereits gebuchten Termine einschliessen.
This plan has recorded transactions. Set a final month to end it.|Dieser Plan hat gebuchte Termine. Zum Beenden einen letzten Monat setzen.
The ledger has reached its budget limit count.|Die maximale Anzahl Budgetlimits ist erreicht.
Some planned items changed. Review the updated list before recording them.|Geplante Posten haben sich geändert. Die aktualisierte Liste vor dem Buchen prüfen.
The matching transaction is no longer available.|Die passende Buchung ist nicht mehr verfügbar.
A similar transaction already exists. Review the suggested match before recording the item.|Eine ähnliche Buchung existiert bereits. Die vorgeschlagene Zuordnung vor dem Buchen prüfen.
Only an unrecorded planned item can be skipped.|Nur ungebuchte geplante Posten können übersprungen werden.
This category is no longer available.|Diese Kategorie ist nicht mehr verfügbar.
The ledger has reached its category limit.|Die maximale Anzahl Kategorien ist erreicht.
Choose a currency before creating a backup.|Vor dem Erstellen einer Sicherung eine Währung wählen.
Use a positive whole amount with no grouping separators.|Einen positiven ganzzahligen Betrag ohne Tausendertrennzeichen verwenden.
Enter an amount within the supported range.|Einen Betrag innerhalb des unterstützten Bereichs eingeben.
Enter a positive amount within the supported range.|Einen positiven Betrag innerhalb des unterstützten Bereichs eingeben.
Could not reach the ledger server. Check your connection and try again.|Der Kassenbuchserver ist nicht erreichbar. Verbindung prüfen und erneut versuchen.
The server returned an invalid revision.|Der Server hat eine ungültige Version zurückgegeben.
The server could not load the ledger. Try again shortly.|Der Server konnte das Kassenbuch nicht laden. In Kürze erneut versuchen.
The server returned an invalid encrypted ledger.|Der Server hat ein ungültiges verschlüsseltes Kassenbuch zurückgegeben.
This ledger exceeds the server save limit.|Dieses Kassenbuch überschreitet das Speicherlimit des Servers.
The server did not confirm the save. Review your ledger before retrying.|Der Server hat das Speichern nicht bestätigt. Das Kassenbuch vor dem erneuten Versuch prüfen.
Could not check for an existing ledger.|Ein vorhandenes Kassenbuch konnte nicht geprüft werden.
A private ledger already exists. Unlock it with its existing passphrase.|Ein privates Kassenbuch existiert bereits. Mit der bestehenden Passphrase entsperren.
Create your private ledger first.|Zuerst ein privates Kassenbuch erstellen.
Unlock your ledger first.|Zuerst das Kassenbuch entsperren.
The encrypted ledger changed. Lock it and unlock it again.|Das verschlüsselte Kassenbuch hat sich geändert. Sperren und erneut entsperren.
The ledger was locked before this change could be saved.|Das Kassenbuch wurde gesperrt, bevor die Änderung gespeichert werden konnte.
The ledger changed on another tab or device. Review the updated ledger and try again.|Das Kassenbuch wurde in einem anderen Tab oder Gerät geändert. Aktualisierte Daten prüfen und erneut versuchen.
Sign in to your private Site to access the server ledger.|Auf der privaten Website anmelden, um auf das Server-Kassenbuch zuzugreifen.
Another tab is blocking the ledger. Close it and retry.|Ein anderer Tab blockiert das Kassenbuch. Diesen schliessen und erneut versuchen.
The storage operation was canceled.|Der Speichervorgang wurde abgebrochen.
Choose a valid Ledger JSON backup.|Eine gültige JSON-Sicherung des Kassenbuchs wählen.
This backup format is unsupported.|Dieses Sicherungsformat wird nicht unterstützt.
This backup uses an unsupported currency.|Diese Sicherung verwendet eine nicht unterstützte Währung.
This backup has an invalid number of categories or transactions.|Diese Sicherung hat eine ungültige Anzahl Kategorien oder Buchungen.
This backup contains an invalid or duplicate category.|Diese Sicherung enthält eine ungültige oder doppelte Kategorie.
This backup contains an invalid or duplicate transaction.|Diese Sicherung enthält eine ungültige oder doppelte Buchung.
A transaction has an invalid planned item link.|Eine Buchung hat eine ungültige Verknüpfung zu einem geplanten Posten.
A transaction has an invalid or duplicate planned item link.|Eine Buchung hat eine ungültige oder doppelte Verknüpfung zu einem geplanten Posten.
This backup has an invalid number of planned items or budget limits.|Diese Sicherung hat eine ungültige Anzahl geplanter Posten oder Budgetlimits.
This backup contains an invalid or duplicate planned item.|Diese Sicherung enthält einen ungültigen oder doppelten geplanten Posten.
A planned item has an invalid skipped month.|Ein geplanter Posten enthält einen ungültigen übersprungenen Monat.
This backup contains an invalid or duplicate budget limit.|Diese Sicherung enthält ein ungültiges oder doppeltes Budgetlimit.
This backup contains a budget limit with an invalid ID.|Diese Sicherung enthält ein Budgetlimit mit ungültiger Kennung.
This ledger is too large for a single server save. Keep your backup before removing old entries.|Dieses Kassenbuch ist für einen einzelnen Speichervorgang zu gross. Vor dem Entfernen alter Buchungen eine Sicherung aufbewahren.
The ledger could not be unlocked. Check your passphrase.|Das Kassenbuch konnte nicht entsperrt werden. Passphrase prüfen.
Excel export supports up to 100 recorded years. Use JSON for the complete backup.|Der Excel-Export unterstützt bis zu 100 erfasste Jahre. JSON für die vollständige Sicherung verwenden.
An amount exceeds Excel precision. Use a JSON backup to preserve the exact amounts.|Ein Betrag überschreitet die Excel-Genauigkeit. Eine JSON-Sicherung bewahrt die exakten Beträge.
This Excel export is too large. Choose a shorter planning horizon.|Dieser Excel-Export ist zu gross. Einen kürzeren Planungszeitraum wählen.
To change the amount, category, or first date, set a final month and create a new item for the following month.|Um Betrag, Kategorie oder erstes Datum zu ändern, einen letzten Monat setzen und ab dem Folgemonat einen neuen Posten erstellen.
Scheduled for this month|Geplant für diesen Monat
Scheduled for this year|Geplant für dieses Jahr
Manage your language, Excel exports, currency, and backups.|Sprache, Excel-Exporte, Währung und Sicherungen verwalten.
`.trim().split('\n').map(line => { const split = line.indexOf('|'); return [line.slice(0, split), line.slice(split + 1)] }))

export function t(text: string, ...values: (string | number)[]): string {
  let translated = language === 'de' ? german[text] ?? text : text
  if (language === 'de') translated = translated.replace(/^Use a positive amount with up to (\d+) decimal places and no grouping separators\.$/, 'Einen positiven Betrag mit höchstens $1 Nachkommastellen und ohne Tausendertrennzeichen verwenden.')
  return translated.replace(/\{(\d+)\}/g, (match, index) => String(values[Number(index)] ?? match))
}
