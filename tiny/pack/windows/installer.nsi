; The installer of SwoopDive for Windows: for the user who starts it, without administrator rights. It keeps every name and place that the installers with Electron used
; (folder, registry, shortcuts), so that it takes the place of those, and is itself found by them. tiny/pack/windows.js gives it:
;   VERSION  ARCH (x64, arm64)  FROM (the folder with the app)  SETUP (swoopdive-setup.exe)  ICON  OUT  KB (what it takes on the disk)
; Arguments: --updated (SwoopDive started it: no questions, and the new version is watched)   /S (silent; the app is not opened, unless --force-run)   /D=<folder> (last)
Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!include "Win\COM.nsh"
!include "Win\Propkey.nsh"

!define NAME "SwoopDive"
!define PROGRAM "SwoopDive.exe"
!define APP_ID "com.akronlogic.swoopdive"
!define GUID "27462281-67bd-5daf-9228-d21950d06588" ; electron-builder made it out of the app's id, and every installation so far is found by it
!define KEY "Software\${GUID}"
!define UNINSTALL "Software\Microsoft\Windows\CurrentVersion\Uninstall\${GUID}"
!define RUN "Software\Microsoft\Windows\CurrentVersion\Run"
!define REMOVER "Uninstall ${NAME}.exe"

Name "${NAME}"
OutFile "${OUT}"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 32
ManifestDPIAware true
ManifestSupportedOS all
AllowSkipFiles off
ShowInstDetails nevershow
ShowUninstDetails nevershow
BrandingText "${NAME} ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${NAME}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "FileDescription" "${NAME} installer"
VIAddVersionKey "CompanyName" "AkronLogic"
VIAddVersionKey "LegalCopyright" "AkronLogic, MIT licence"

Var Updated  ; 1: SwoopDive itself started this
Var Fresh    ; 1: there was no SwoopDive of this user
Var Linked   ; 1: the user has the shortcut on the desktop
Var Shared   ; where an older installation for all users is, or empty
Var WasNumber
Var Lock     ; held while files are changed
Var Answer

!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define MUI_ABORTWARNING
!define MUI_CUSTOMFUNCTION_ABORT aborted
!define MUI_PAGE_CUSTOMFUNCTION_PRE only_new
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE own_folder
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_PAGE_CUSTOMFUNCTION_PRE not_updated
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_FUNCTION open_app
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

; The words of the pages come with NSIS. The first language is the one for everybody else.
!macro TONGUE T
  !insertmacro MUI_LANGUAGE "${T}"
!macroend
!insertmacro TONGUE "English"
!insertmacro TONGUE "German"
!insertmacro TONGUE "French"
!insertmacro TONGUE "Spanish"
!insertmacro TONGUE "SpanishInternational"
!insertmacro TONGUE "Italian"
!insertmacro TONGUE "Portuguese"
!insertmacro TONGUE "PortugueseBR"
!insertmacro TONGUE "Dutch"
!insertmacro TONGUE "Polish"
!insertmacro TONGUE "Russian"
!insertmacro TONGUE "Ukrainian"
!insertmacro TONGUE "Turkish"
!insertmacro TONGUE "Arabic"
!insertmacro TONGUE "Hindi"
!insertmacro TONGUE "SimpChinese"
!insertmacro TONGUE "TradChinese"
!insertmacro TONGUE "Japanese"
!insertmacro TONGUE "Korean"
!insertmacro TONGUE "Swedish"

; Windows shows notices, and groups the windows in the task bar, by this name in the shortcut.
!macro NAMED LNK
  !insertmacro ComHlpr_CreateInProcInstance ${CLSID_ShellLink} ${IID_IShellLink} r1 ""
  ${If} $1 P<> 0
    ${IUnknown::QueryInterface} $1 '("${IID_IPersistFile}",.r2)'
    ${If} $2 P<> 0
      ${IPersistFile::Load} $2 '("${LNK}",2)'
      ${IUnknown::QueryInterface} $1 '("${IID_IPropertyStore}",.r3)'
      ${If} $3 P<> 0
        System::Call 'Oleaut32::SysAllocString(w "${APP_ID}")p.r4'
        System::Call '*${SYSSTRUCT_PROPERTYKEY}(${PKEY_AppUserModel_ID})p.r5'
        System::Call '*${SYSSTRUCT_PROPVARIANT}(${VT_BSTR},,&i4 r4)p.r6'
        ${IPropertyStore::SetValue} $3 '($5,$6)'
        ${IPropertyStore::Commit} $3 ""
        ${IPersistFile::Save} $2 '("${LNK}",1)'
        System::Call 'Oleaut32::SysFreeString(p r4)'
        System::Free $5
        System::Free $6
        ${IUnknown::Release} $3 ""
      ${EndIf}
      ${IUnknown::Release} $2 ""
    ${EndIf}
    ${IUnknown::Release} $1 ""
  ${EndIf}
!macroend

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "SwoopDive needs a 64-bit Windows." /SD IDOK
    Quit
  ${EndIf}
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "SwoopDive needs Windows 10 or later." /SD IDOK
    Quit
  ${EndIf}
!if ${ARCH} == "arm64"
  ${IfNot} ${IsNativeARM64}
    MessageBox MB_OK|MB_ICONSTOP "This SwoopDive is for computers with an ARM processor. Take the one for x64." /SD IDOK
    Quit
  ${EndIf}
!endif
  ; two at a time would write over each other
  System::Call 'kernel32::CreateMutex(p 0, i 0, t "${APP_ID}-setup")p.r1 ?e'
  Pop $0
  StrCpy $Lock $1
  ${If} $0 = 183
    Quit
  ${EndIf}
  SetShellVarContext current
  SetRegView 64
  StrCpy $Updated 0
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "--updated" $R1
  ${IfNot} ${Errors}
    StrCpy $Updated 1
  ${EndIf}
  ReadRegStr $R2 HKCU "${KEY}" "InstallLocation"
  ${If} $R2 != ""
  ${AndIfNot} ${FileExists} "$R2\${PROGRAM}"
    StrCpy $R2 "" ; it was deleted by hand
  ${EndIf}
  StrCpy $Fresh 0
  ${If} $R2 == ""
    StrCpy $Fresh 1
  ${EndIf}
  ${If} $INSTDIR == "" ; no /D=
    StrCpy $INSTDIR $R2
    ${If} $R2 == ""
      StrCpy $INSTDIR "$LOCALAPPDATA\Programs\${NAME}"
    ${EndIf}
  ${EndIf}
  ReadRegStr $Shared HKLM "${KEY}" "InstallLocation"
  ReadRegStr $WasNumber HKCU "${UNINSTALL}" "DisplayVersion"
  InitPluginsDir
  ; not under its own name: Windows takes a program without a manifest for an installer when "setup", "install", "update" or "patch" stands in its name, and on ARM it then refuses to start it without an administrator (error 740)
  File "/oname=$PLUGINSDIR\swoopdive-hand.exe" "${SETUP}"
FunctionEnd

Function only_new ; where it goes is asked once
  ${If} $Updated = 1
  ${OrIf} $Fresh = 0
    Abort
  ${EndIf}
FunctionEnd
Function own_folder ; always a folder of its own: the whole of it is replaced by the next version
  ${GetFileName} "$INSTDIR" $R0
  ${If} $R0 != "${NAME}"
    StrCpy $INSTDIR "$INSTDIR\${NAME}"
  ${EndIf}
  ${If} ${FileExists} "$INSTDIR\*.*"
  ${AndIfNot} ${FileExists} "$INSTDIR\${PROGRAM}"
    MessageBox MB_OK|MB_ICONEXCLAMATION "There is a folder $INSTDIR already, and it is not SwoopDive's. Please take another place."
    Abort
  ${EndIf}
FunctionEnd
Function not_updated
  ${If} $Updated = 1
    Abort
  ${EndIf}
FunctionEnd
Function open_app
  Exec '"$INSTDIR\${PROGRAM}"'
FunctionEnd
Function aborted ; the user closed it before anything was changed, and SwoopDive had been running
  ${If} $Updated = 1
  ${AndIf} ${FileExists} "$INSTDIR\${PROGRAM}"
    Call open_app
  ${EndIf}
FunctionEnd

!macro HELPER WORDS
  ClearErrors ; ExecWait only ever sets the flag, and anything before it may have: a value that is not in the registry does
  ExecWait '"$PLUGINSDIR\swoopdive-hand.exe" ${WORDS}' $Answer
  ${If} ${Errors}
    StrCpy $Answer 1
    ClearErrors
  ${EndIf}
!macroend

; It is over, and the user reads why. After an update the version that was there is opened first, so nobody is without SwoopDive until he has pressed OK; and another try finds no lock.
!macro SORRY CODE ICON WORDS
  ${If} $Updated = 1
  ${AndIf} ${FileExists} "$INSTDIR\${PROGRAM}"
    Call open_app
  ${EndIf}
  System::Call 'kernel32::CloseHandle(p $Lock)'
  MessageBox MB_OK|${ICON} "${WORDS}" /SD IDOK
  SetErrorLevel ${CODE}
  Quit
!macroend

Section "Install"
  SetAutoClose true
  SetDetailsPrint textonly
  SetShellVarContext current
  SetRegView 64

  ; first of all, and before anything is changed: what the windows are drawn with. Windows 11 has it, and nearly every Windows 10
  DetailPrint "Looking for Microsoft's WebView2"
  !insertmacro HELPER 'webview "$PLUGINSDIR" --silent'
  ${If} $Answer <> 0
    !insertmacro HELPER 'tell "$INSTDIR" webview'
    !insertmacro SORRY 3 MB_ICONEXCLAMATION "SwoopDive draws its windows with Microsoft's WebView2, which this computer does not have, and it could not be fetched from Microsoft.$\r$\n$\r$\nPlease install it from https://go.microsoft.com/fwlink/p/?LinkId=2124703 and start this again. Nothing on your computer was changed."
  ${EndIf}

  DetailPrint "Closing SwoopDive"
  !insertmacro HELPER 'close "$INSTDIR" 15'
  ${If} $Answer = 0
    !insertmacro HELPER 'aside "$INSTDIR"'
  ${EndIf}
  ${If} $Answer <> 0
    !insertmacro HELPER 'back "$INSTDIR" running'
    !insertmacro SORRY 4 MB_ICONEXCLAMATION "SwoopDive is still in use by another program, so it could not be replaced. Restart the computer and try again. Nothing was changed."
  ${EndIf}

  DetailPrint "Laying the files"
  ClearErrors
  SetOutPath "$INSTDIR"
  File /r "${FROM}\*"
  WriteUninstaller "$INSTDIR\${REMOVER}"
  ${If} ${Errors}
  ${OrIfNot} ${FileExists} "$INSTDIR\${PROGRAM}"
    SetOutPath "$TEMP"
    !insertmacro HELPER 'back "$INSTDIR" place' ; and opened
    System::Call 'kernel32::CloseHandle(p $Lock)'
    MessageBox MB_OK|MB_ICONSTOP "The files of SwoopDive could not be written to $INSTDIR. Is the disk full? What was there before is back." /SD IDOK
    SetErrorLevel 5
    Quit
  ${EndIf}
  SetOutPath "$TEMP" ; this program does not stand in the folder any more

  StrCpy $Linked $Fresh
  ${If} ${FileExists} "$DESKTOP\${NAME}.lnk"
    StrCpy $Linked 1
  ${EndIf}
  ${If} $Shared != ""
    StrCpy $Linked 1
  ${EndIf}
  Call shortcuts
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "KeepShortcuts" "true"
  WriteRegStr HKCU "${KEY}" "ShortcutName" "${NAME}"
  WriteRegStr HKCU "${UNINSTALL}" "UninstallString" '"$INSTDIR\${REMOVER}" /currentuser'
  WriteRegStr HKCU "${UNINSTALL}" "QuietUninstallString" '"$INSTDIR\${REMOVER}" /currentuser /S'
  WriteRegStr HKCU "${UNINSTALL}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayIcon" "$INSTDIR\${PROGRAM},0"
  WriteRegStr HKCU "${UNINSTALL}" "Publisher" "AkronLogic"
  WriteRegDWORD HKCU "${UNINSTALL}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL}" "NoRepair" 1
  StrCpy $R9 "${VERSION}"
  Call number
  WriteRegDWORD HKCU "${UNINSTALL}" "EstimatedSize" ${KB}
  ; it started with Windows, and keeps to it when it is somewhere else now
  ReadRegStr $R0 HKCU "${RUN}" "${APP_ID}"
  ${If} $R0 != ""
    WriteRegStr HKCU "${RUN}" "${APP_ID}" '"$INSTDIR\${PROGRAM}" --hidden'
  ${EndIf}

  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "--force-run" $R1
  ${If} ${Errors}
    StrCpy $R1 0
  ${Else}
    StrCpy $R1 1
  ${EndIf}
  ClearErrors
  ${If} $Updated = 1
    ${IfNot} ${Silent}
      StrCpy $R1 1
    ${EndIf}
  ${EndIf}
  ${If} $R1 = 1
    DetailPrint "Starting SwoopDive ${VERSION}"
    HideWindow
    !insertmacro HELPER 'start "$INSTDIR" ${VERSION} 40'
    ${If} $Answer <> 0 ; the old version is back and opened, and says why
      ${If} $WasNumber != ""
        StrCpy $R9 $WasNumber
        Call number
        Call shortcuts
      ${EndIf}
      SetErrorLevel 6
      Quit
    ${EndIf}
  ${Else}
    !insertmacro HELPER 'done "$INSTDIR"'
  ${EndIf}

  ; what the installers with Electron kept for their next update: a copy of themselves, 120 MB
  ${If} ${FileExists} "$LOCALAPPDATA\swoopdive-app-updater\installer.exe"
    Delete "$LOCALAPPDATA\swoopdive-app-updater\installer.exe"
    RMDir "$LOCALAPPDATA\swoopdive-app-updater"
  ${EndIf}
  ; one that was installed for all users, which only an administrator can take away: Windows asks. What the user has in SwoopDive stays in any case
  ${If} $Shared != ""
  ${AndIf} $Shared != $INSTDIR
  ${AndIf} ${FileExists} "$Shared\${REMOVER}"
  ${AndIfNot} ${Silent}
    ExecShell "runas" "$Shared\${REMOVER}" "/S /allusers /KEEP_APP_DATA --updated"
  ${EndIf}
SectionEnd

Function shortcuts
  CreateShortCut "$SMPROGRAMS\${NAME}.lnk" "$INSTDIR\${PROGRAM}" "" "$INSTDIR\${PROGRAM}" 0 "" "" "An AI uses your computer: it sees the screen, clicks and types"
  !insertmacro NAMED "$SMPROGRAMS\${NAME}.lnk"
  ${If} $Linked = 1
    CreateShortCut "$DESKTOP\${NAME}.lnk" "$INSTDIR\${PROGRAM}" "" "$INSTDIR\${PROGRAM}" 0 "" "" "An AI uses your computer: it sees the screen, clicks and types"
    !insertmacro NAMED "$DESKTOP\${NAME}.lnk"
  ${EndIf}
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
FunctionEnd
Function number ; $R9: the version that Windows shows in its list of apps
  WriteRegStr HKCU "${UNINSTALL}" "DisplayName" "${NAME} $R9"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayVersion" "$R9"
FunctionEnd

Function un.onInit
  SetShellVarContext current
  SetRegView 64
  ${IfNot} ${FileExists} "$INSTDIR\${PROGRAM}"
    ${IfNot} ${FileExists} "$INSTDIR\resources\app\*.*"
      MessageBox MB_OK|MB_ICONSTOP "There is no SwoopDive in $INSTDIR." /SD IDOK
      Quit
    ${EndIf}
  ${EndIf}
  InitPluginsDir
  File "/oname=$PLUGINSDIR\swoopdive-hand.exe" "${SETUP}"
FunctionEnd
Section "Uninstall"
  SetAutoClose true
  SetOutPath "$TEMP"
  ExecWait '"$PLUGINSDIR\swoopdive-hand.exe" close "$INSTDIR" 1' $Answer
  Delete "$SMPROGRAMS\${NAME}.lnk"
  Delete "$DESKTOP\${NAME}.lnk"
  DeleteRegValue HKCU "${RUN}" "${APP_ID}"
  DeleteRegKey HKCU "${UNINSTALL}"
  DeleteRegKey HKCU "${KEY}"
  RMDir /r "$INSTDIR"
  ; the settings and the chats stay in %APPDATA%\SwoopDive App (and in SwoopDive, those of the version with Electron), as always
SectionEnd
