!macro customInstall
  CreateShortcut "$SMPROGRAMS\NCS Player.lnk" "$INSTDIR\resources\ncs-player\NCSPlayer.exe" "" "$INSTDIR\resources\ncs-player\NCSPlayer.exe" 0
!macroend

!macro customUnInstall
  Delete "$SMPROGRAMS\NCS Player.lnk"
!macroend
