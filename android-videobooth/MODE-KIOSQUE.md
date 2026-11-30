# Mode kiosque (tablette verrouillée)

Une seule fois par tablette, depuis un PC (câble USB, « Débogage USB » activé) :

1. Supprimer temporairement les comptes de la tablette (Réglages → Comptes : Google, Samsung…). Android refuse sinon.
2. Installer l'APK, puis :
   `adb shell dpm set-device-owner com.vespraevent.videobooth/.AdminReceiver`
3. Relancer l'application : barre d'état, Retour/Accueil/Récents et menu d'extinction sont bloqués.
4. Cadenas (en haut à droite) + code 0104 : le verrou est levé tant qu'on est dans les réglages de l'appli.

Retour arrière : `adb shell dpm remove-active-admin com.vespraevent.videobooth/.AdminReceiver`
