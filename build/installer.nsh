!macro customInit
  ; Detect an existing Aetherity installation and offer a clean in-place update.
  ; AppData\Roaming\aetherity (models, Vulkan engine, settings, chats) is never touched.
  IfSilent aetherity_skip_update
  ReadRegStr $R0 HKCU "${UNINSTALL_REGISTRY_KEY}" "UninstallString"
  StrCmp $R0 "" aetherity_skip_update
  ReadRegStr $R1 HKCU "${UNINSTALL_REGISTRY_KEY}" "DisplayVersion"
  ReadRegStr $R2 HKCU "${INSTALL_REGISTRY_KEY}" "InstallLocation"
  StrCmp $R1 "" 0 aetherity_has_ver
    StrCpy $R1 "an older version"
  aetherity_has_ver:
  MessageBox MB_YESNO|MB_ICONQUESTION "Aetherity ($R1) is already installed.$\r$\n$\r$\nUpdate cleanly to Aetherity v${VERSION}?$\r$\nYour downloaded models, Vulkan engine, settings, and chats will be preserved." IDYES aetherity_do_update
    Abort
  aetherity_do_update:
    ; Close running Aetherity before replacing files
    nsExec::ExecToStack 'taskkill /F /T /IM Aetherity.exe'
    Pop $R3
    Pop $R4
    StrCmp $R2 "" aetherity_skip_update
      StrCpy $INSTDIR $R2
    Sleep 400
  aetherity_skip_update:
!macroend
