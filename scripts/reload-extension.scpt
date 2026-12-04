on run argv
    if (count of argv) is not 2 then error "Expected an extension ID and a build ID."
    set helperURL to "chrome-extension://" & item 1 of argv & "/dev-reload.html"
    set buildID to item 2 of argv
    set verifyURL to helperURL & "?verify=" & buildID
    set readyTitle to "CommandCenter ready " & buildID
    set checkingTitle to "CommandCenter checking " & buildID

    if application "Brave Browser" is not running then error "Open Brave and select a tab to refresh."
    tell application "Brave Browser"
        if (count windows) is 0 then error "Open a Brave window and select a tab to refresh."
        set windowID to id of front window
        tell window id windowID
            set originalTabID to id of active tab
            set originalURL to URL of active tab
        end tell
    end tell

    set helperTabID to missing value
    try
        set helperTabID to my makeHelperTab(windowID)
        tell application "Brave Browser" to set URL of tab id helperTabID of window id windowID to (helperURL & "?reload=" & buildID)

        set triggered to false
        repeat 40 times
            tell application "Brave Browser"
                tell window id windowID
                    if not (exists tab id helperTabID) then
                        set triggered to true
                    else
                        set triggerTitle to title of tab id helperTabID
                        if triggerTitle is "CommandCenter reload refused" then error "The installed CommandCenter is not an unpacked development extension."
                        if URL of tab id helperTabID is verifyURL then set triggered to true
                    end if
                end tell
            end tell
            if triggered then exit repeat
            delay 0.2
        end repeat
        if not triggered then error "Brave did not acknowledge the private reload command."

        set verified to false
        repeat 60 times
            tell application "Brave Browser"
                tell window id windowID
                    if not (exists tab id helperTabID) then
                        set helperTabID to my makeHelperTab(windowID)
                        set URL of tab id helperTabID to verifyURL
                    else if URL of tab id helperTabID is verifyURL and title of tab id helperTabID is readyTitle then
                        set verified to true
                    else if title of tab id helperTabID is not checkingTitle and not (loading of tab id helperTabID) then
                        reload tab id helperTabID
                    end if
                end tell
            end tell
            if verified then exit repeat
            delay 0.2
        end repeat
        if not verified then error "Brave did not report the expected CommandCenter build."
    on error errorMessage number errorNumber
        my closeHelperTab(windowID, helperTabID)
        error errorMessage number errorNumber
    end try

    my closeHelperTab(windowID, helperTabID)

    tell application "Brave Browser"
        tell window id windowID
            if not (exists tab id originalTabID) then error "The extension reloaded, but the original tab was closed."
            if URL of tab id originalTabID is not originalURL then error "The extension reloaded, but the original tab navigated to another page."
            reload tab id originalTabID
        end tell
    end tell

    return "Verified CommandCenter build " & buildID & " and refreshed the original Brave tab."
end run

on makeHelperTab(windowID)
    tell application "Brave Browser"
        tell window id windowID
            set helperTab to make new tab at end of tabs
            return id of helperTab
        end tell
    end tell
end makeHelperTab

on closeHelperTab(windowID, tabID)
    if tabID is missing value then return
    tell application "Brave Browser"
        if exists window id windowID then
            tell window id windowID
                if exists tab id tabID then close tab id tabID
            end tell
        end if
    end tell
end closeHelperTab
