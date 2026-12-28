; The app registers itself with the browsers at every start (src/main/browsers.js), and to start with Windows (startup in main.js).
; Removing it takes that back.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegKey HKCU "Software\Google\Chrome\NativeMessagingHosts\io.github.mug_costanza.youtube_popout"
    DeleteRegKey HKCU "Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\io.github.mug_costanza.youtube_popout"
    DeleteRegKey HKCU "Software\Microsoft\Edge\NativeMessagingHosts\io.github.mug_costanza.youtube_popout"
    DeleteRegKey HKCU "Software\Chromium\NativeMessagingHosts\io.github.mug_costanza.youtube_popout"
    DeleteRegKey HKCU "Software\Vivaldi\NativeMessagingHosts\io.github.mug_costanza.youtube_popout"
    DeleteRegKey HKCU "Software\Mozilla\NativeMessagingHosts\io.github.mug_costanza.youtube_popout"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "YouTube Pop-out"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "YouTube Pop-out"
    RMDir /r "$APPDATA\YouTube Pop-out\browser"
  ${endIf}
!macroend
