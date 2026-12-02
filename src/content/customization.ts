import type { ContentUrls } from './utils';

export type KeyFunction = () => [
    string, () => void, ContentUrls | undefined
];
export type KeyMap = { [key: string]: KeyFunction };

export function makeKeyFunction(key: string, description: string, run: () => void, urls?: ContentUrls): KeyMap {
    return {
        [key]: () => {
            return [
                description,
                run,
                urls
            ];
        }
    }
}

export type SiteScript = {
    urls: ContentUrls;
    description: string;
    setup: () => void;
}

export function siteScript(urls: ContentUrls, description: string, setup: () => void) {
    return { urls, description, setup };
}

