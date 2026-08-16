import {
    Router,
    WindowRouter,
    getGamepadNavigationTrees,
} from "@decky/ui";
import isEqual from "lodash/isEqual";
import { useEffect, useState } from "react";

import { useGlobalState } from "./globalState";
import { intersectRectangles } from "./geometry";
import { UIComposition, useUIComposition } from "./useUIComposition";
import {
    getPictureSize,
    getScreenSize,
    getVirtualKeyboardHeight,
    isVirtualKeyboardVisible,
    Position,
    ViewMode,
} from "./util";

interface BrowserProps {
    url: string
    visible: boolean
    x: number
    y: number
    width: number
    height: number
}

const Browser = ({ url, visible, x, y, width, height }: BrowserProps) => {
    useUIComposition(UIComposition.Notification);

    const [{ browser, view }] = useState<{ browser: any, view: any }>(() => {
        const root: WindowRouter & any = Router.WindowStore?.GamepadUIMainWindowInstance;
        const view = root.CreateBrowserView("pip");
        const browser = view.GetBrowser();

        window['pip' as any] = view;

        return {
            view,
            browser
        }
    });

    useEffect(() => {
        browser.SetVisible(visible);
    }, [visible]);

    useEffect(() => {
        view.LoadURL(url);
    }, [url]);

    useEffect(() => {
        browser.SetBounds(x, y, width, height);
    }, [x, y, width, height]);

    useEffect(() => {
        return () => view.Destroy();
    }, []);

    return null;
}

const getBounds = (document: any) => {
    return {
        x: document?.defaultView?.screenLeft,
        y: document?.defaultView?.screenTop,
        width: document?.defaultView?.outerWidth,
        height: document?.defaultView?.outerHeight,
    };
}

const getDeckComponentBounds = () => {
    const screen = getScreenSize();
    const trees = getGamepadNavigationTrees();

    const nav = trees.find((tree: any) => tree?.id === 'MainNavMenuContainer')?.m_Root?.m_element?.ownerDocument.defaultView ?? null
    const navHidden = nav?.document.hidden;
    const navBounds = navHidden
        ? null
        : getBounds(nav?.document);

    const qam = trees.find((tree: any) => tree?.id === 'QuickAccess-NA')?.m_Root?.m_element?.ownerDocument.defaultView ?? null
    const qamHidden = qam?.document.hidden;
    const qamBounds = qamHidden
        ? null
        : getBounds(qam?.document);

    const virtualKeyboardHidden = !isVirtualKeyboardVisible();
    // the height is still a guess, gotta figure out how to inspect the keyboard DOM
    const virtualKeyboardHeight = getVirtualKeyboardHeight(screen);
    const virtualKeyboardBounds = virtualKeyboardHidden
        ? null
        : {
            x: 0,
            y: screen.height - virtualKeyboardHeight,
            width: screen.width,
            height: virtualKeyboardHeight
        };

    return {
        screen,
        nav: navBounds,
        qam: qamBounds,
        virtualKeyboard: virtualKeyboardBounds,
    }
}

const useDeckComponentBounds = () => {
    const [state, setState] = useState(getDeckComponentBounds());

    useEffect(() => {
        const interval = setInterval(() => {
            setState(current => {
                const next = getDeckComponentBounds();
                return isEqual(next, current)
                    ? current
                    : next;
            });
        }, 250);

        return () => clearInterval(interval);
    }, []);

    return state;
}

export const Pip = () => {
    const { screen, nav, qam, virtualKeyboard } = useDeckComponentBounds();
    const [{ viewMode, position, size, url, visible, ...settings }] = useGlobalState();

    const picture = getPictureSize(screen);
    const pictureWidth = picture.width * size;
    const pictureHeight = picture.height * size;

    const availableBounds = [{
        x: 0,
        y: 0,
        width: screen.width,
        height: screen.height
    }];

    if (nav) {
        // the area to the right of the nav menu's right edge
        const navRight = Math.min(nav.x + nav.width, screen.width);

        availableBounds.push({
            x: navRight,
            y: 0,
            width: screen.width - navRight,
            height: screen.height
        });
    }

    if (qam) {
        // the area to the left of the QAM's left edge. Its window is often wider
        // than the slice of screen it covers, so anchor on x rather than width.
        const qamLeft = Math.max(0, Math.min(qam.x, screen.width));

        availableBounds.push({
            x: 0,
            y: 0,
            width: qamLeft,
            height: screen.height
        });
    }

    if (virtualKeyboard) {
        availableBounds.push({
            x: 0,
            y: 0,
            width: screen.width,
            height: screen.height - virtualKeyboard.height
        });
    }

    const bounds = intersectRectangles(availableBounds) ?? {
        x: 0,
        y: 0,
        width: screen.width,
        height: screen.height
    };

    const margin = viewMode == ViewMode.Expand
        ? 30
        : settings.margin;

    bounds.x += margin;
    bounds.y += margin;
    bounds.width -= margin * 2;
    bounds.height -= margin * 2;

    switch (viewMode) {
        case ViewMode.Expand: {
            // do nothing, screen is calculated initially to fullscreen
        } break;

        case ViewMode.Picture: {
            switch (position) {
                case Position.Top: {
                    bounds.x += bounds.width / 2 - pictureWidth / 2;
                } break;
                case Position.TopRight: {
                    bounds.x += bounds.width - pictureWidth;
                } break;
                case Position.Right: {
                    bounds.x += bounds.width - pictureWidth;
                    bounds.y += bounds.height / 2 - pictureHeight / 2;
                } break;
                case Position.BottomRight: {
                    bounds.x += bounds.width - pictureWidth;
                    bounds.y += bounds.height - pictureHeight;
                } break;
                case Position.Bottom: {
                    bounds.x += bounds.width / 2 - pictureWidth / 2;
                    bounds.y += bounds.height - pictureHeight;
                } break;
                case Position.BottomLeft: {
                    bounds.y += bounds.height - pictureHeight;
                } break;
                case Position.Left: {
                    bounds.y += bounds.height / 2 - pictureHeight / 2;
                } break;
                case Position.TopLeft: {
                    // do nothing, screen is calculated initially to top left
                } break;
            }

            bounds.width = pictureWidth;
            bounds.height = pictureHeight;
        } break;
    }

    return <Browser
        url={url}
        visible={visible}
        {...bounds} />;
}

export const PipOuter = () => {
    const [{ viewMode }] = useGlobalState();

    if (viewMode == ViewMode.Closed) {
        return null;
    }

    return <Pip />;
}