# Mode kiosque (tablette verrouillée) — Samsung Galaxy Tab S10 FE+ 5G

Une seule fois, depuis un PC Windows relié en USB-C.

## Sur le PC
1. Télécharger « SDK Platform-Tools for Windows » (developer.android.com/tools/releases/platform-tools) et décompresser le dossier.
2. Sur le PC, ouvrir www.vespraevent.fr/telecharger, saisir le mot de passe, télécharger l’application Android, puis déplacer `vespra-videobooth.apk` dans le dossier `platform-tools`.

## Sur la tablette
1. Réglages → À propos de la tablette → Informations sur le logiciel → toucher 7 fois « Numéro de version ».
2. Réglages → Options pour les développeurs → activer « Débogage USB ».
3. Réglages → Comptes et sauvegarde → Gérer les comptes : retirer TOUS les comptes (Google, Samsung). Android refuse sinon.
4. Brancher le câble USB-C ; sur la tablette, accepter « Autoriser le débogage USB ? ».

## Sur le PC (dans le dossier platform-tools : Maj + clic droit → « Ouvrir dans le terminal »)
    .\adb devices
    .\adb install -r vespra-videobooth.apk
    .\adb shell dpm set-device-owner com.vespraevent.videobooth/.AdminReceiver

Résultat attendu : « Success: Device owner set to package … ». Ouvrir ensuite l'application : plus de Retour/Accueil/Récents, plus de volet, plus de menu d'extinction.

## Retour arrière
    .\adb shell dpm remove-active-admin com.vespraevent.videobooth/.AdminReceiver
