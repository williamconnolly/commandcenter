// Adapted from Tridactyl's hintnames_uniform, Apache-2.0.
// Copyright 2020 Colin Caine, Oliver Blanthorn and Koushien.
// https://github.com/tridactyl/tridactyl/blob/a296f0728d10f9a67a38555f38b85a1d4b726021/src/content/hinting.ts
// CommandCenter uses a fixed alphabet and enumerates labels directly.
const alphabet = 'asdfghjkl';

export function hintLabels(count: number): string[] {
    let length = 1;
    while (alphabet.length ** length < count) {
        length++;
    }

    return Array.from({ length: count }, (_, index) => {
        let label = '';
        for (let digit = 0; digit < length; digit++) {
            label = alphabet[index % alphabet.length] + label;
            index = Math.floor(index / alphabet.length);
        }
        return label;
    });
}
