package com.vespraevent.videobooth;

import android.app.admin.DeviceAdminReceiver;

/* Propriétaire de l'appareil (activé une seule fois depuis un PC, voir MODE-KIOSQUE.md) :
   permet le verrouillage complet de la tablette, sans la fenêtre « L'application est épinglée ». */
public class AdminReceiver extends DeviceAdminReceiver { }
