export type VideoSeekRule = {
    urlPattern: string;
    videoSelector: string;
};

export type IStorage = {
    githubUsername: string;
    gDoubleTime: number;
    vimKeysBlacklistCSV: string;
    scrollSmooth: boolean;
    newTabBackgroundColor: string;
    redditThumbnailSizeIncrement: number;
    currentRedditThumbnailSize: number;
    awsProfileNamesCSV: string;
    videoSeekRules: VideoSeekRule[];
    submitSelector: string;
};

const defaultStorage: IStorage = {
    githubUsername: import.meta.env.VITE_GITHUB_USERNAME || '',
    gDoubleTime: 350,
    submitSelector: 'button[data-testid="fastDownloadBtn"], div.k2s-preview ~ a',
    vimKeysBlacklistCSV: 'google.com, gmail.com',
    scrollSmooth: true,
    newTabBackgroundColor: '#202124', // $kh-black value
    redditThumbnailSizeIncrement: 5,
    currentRedditThumbnailSize: 100,
    awsProfileNamesCSV: 'sema4ai-backend-dev, sema4ai-backend-prod',
    videoSeekRules: [{
        urlPattern: 's.cc',
        videoSelector: '[data-testid="video-player"] video',
    }],
};

const kvmPasswordDefault = { kvmPassword: '' };
function normalizeVideoSeekRules(value: unknown): VideoSeekRule[] {
    if (!Array.isArray(value)) {
        return defaultStorage.videoSeekRules.map(rule => ({ ...rule }));
    }

    return value.flatMap(rule => {
        if (!rule || typeof rule !== 'object') {
            return [];
        }

        const { urlPattern, videoSelector } = rule as Partial<VideoSeekRule>;
        if (typeof urlPattern !== 'string' || typeof videoSelector !== 'string') {
            return [];
        }

        return [{ urlPattern, videoSelector }];
    });
}

export async function resetStorage() {
    await storage.set({ ...defaultStorage });
    await chrome.storage.local.remove('kvmPassword');
}

export const storage = {
    get: async (): Promise<IStorage> => {
        const stored = await chrome.storage.sync.get(defaultStorage);
        return {
            ...defaultStorage,
            ...stored,
            videoSeekRules: normalizeVideoSeekRules(stored.videoSeekRules),
        };
    },
    set: (value: IStorage): Promise<void> => chrome.storage.sync.set(value),
    getKvmPassword: async (): Promise<string> => {
        const { kvmPassword } = await chrome.storage.local.get(kvmPasswordDefault);
        return kvmPassword;
    },
    setKvmPassword: (kvmPassword: string): Promise<void> => chrome.storage.local.set({ kvmPassword }),
};
