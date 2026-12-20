const HarpFavoriteImport = (() => {
    function clean(value) {
        return typeof value === 'string' ? value.trim() : '';
    }

    function validate(item) {
        const title = clean(item?.title);
        const artist = clean(item?.artist);
        if (!title || !artist) throw new Error('Each song needs a title and an artist.');

        const result = { title, artist };
        for (const key of ['version', 'url', 'source', 'sourceId', 'isrc', 'album']) {
            const value = clean(item[key]);
            if (value) result[key] = value;
        }
        if (result.url) {
            try {
                const url = new URL(result.url);
                if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error();
            } catch {
                throw new Error('Song links must be HTTP or HTTPS URLs.');
            }
        }
        return result;
    }

    function normalize(value) {
        return clean(value).normalize('NFKC').toLowerCase()
            .replace(/[\u064A\u0649]/g, '\u06CC')
            .replace(/\u0643/g, '\u06A9')
            .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u0640]/g, '')
            .replace(/[\u200C\u200D]/g, ' ')
            .replace(/[\s\p{P}]+/gu, ' ').trim();
    }

    function csvRows(text, delimiter) {
        const rows = [];
        let row = [];
        let field = '';
        let quoted = false;
        for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            if (quoted) {
                if (ch === '"' && text[i + 1] === '"') {
                    field += '"';
                    i++;
                } else if (ch === '"') quoted = false;
                else field += ch;
            } else if (ch === '"' && !field) quoted = true;
            else if (ch === delimiter) {
                row.push(field);
                field = '';
            } else if (ch === '\n' || ch === '\r') {
                row.push(field);
                if (row.some(clean)) rows.push(row);
                field = '';
                row = [];
                if (ch === '\r' && text[i + 1] === '\n') i++;
            } else field += ch;
        }
        if (quoted) throw new Error('A CSV field has an unclosed quote.');
        row.push(field);
        if (row.some(clean)) rows.push(row);
        return rows;
    }

    const headerAliases = {
        title: ['title', 'track', 'trackname', 'tracktitle', 'song', 'songname', 'name', 'videotitle'],
        artist: ['artist', 'artists', 'artistname', 'artistnames', 'trackartist', 'author', 'channel', 'channelname', 'uploader'],
        album: ['album', 'albumname', 'albumtitle'],
        isrc: ['isrc'],
        version: ['version', 'trackversion'],
        source: ['source', 'platform', 'service'],
        sourceId: ['sourceid', 'trackid', 'videoid', 'youtubeid', 'spotifyid', 'spotifyuri', 'trackuri', 'id'],
        url: ['url', 'sourceurl', 'trackurl', 'link', 'videourl', 'spotifyurl']
    };

    function headerKey(header) {
        const key = clean(header).toLowerCase().replace(/[^a-z]/g, '');
        return Object.keys(headerAliases).find(name => headerAliases[name].includes(key));
    }

    function splitTitle(value) {
        const [artist, ...rest] = clean(value).split(/\s+[-–—]\s+/u);
        if (!rest.length) return { title: value };
        return { artist, title: rest.join(' - ') };
    }

    function parseCsv(text) {
        const firstLine = text.split(/\r?\n/, 1)[0];
        const choices = [',', ';', '\t', '|'].map(delimiter => {
            const headers = csvRows(firstLine, delimiter)[0] || [];
            return { delimiter, keys: headers.map(headerKey), count: headers.length };
        });
        const chosen = choices.sort((a, b) => (
            b.keys.filter(Boolean).length - a.keys.filter(Boolean).length || b.count - a.count
        ))[0];
        if (!chosen.keys.includes('title')) {
            throw new Error('CSV must have a title column and an artist column, or video titles containing artist and song.');
        }
        return csvRows(text, chosen.delimiter).slice(1).map(row => {
            const item = {};
            chosen.keys.forEach((key, index) => {
                if (key && row[index] !== undefined) item[key] = row[index];
            });
            return clean(item.artist) ? item : { ...item, ...splitTitle(item.title) };
        });
    }

    function parseSpotify(text) {
        let json;
        try { json = JSON.parse(text); }
        catch { throw new Error('The JSON could not be read.'); }
        const rows = Array.isArray(json) ? json : [json.tracks, json.items, json.playlists].find(Array.isArray);
        if (!rows) throw new Error('No song list was found in the JSON.');
        return rows.flatMap(row => {
            if (Array.isArray(row?.items)) return row.items.map(spotifyItem);
            return [spotifyItem(row)];
        });
    }

    function spotifyItem(row) {
        const track = row?.track && typeof row.track === 'object' ? row.track : row;
        const artists = Array.isArray(track?.artists)
            ? track.artists.map(artist => clean(typeof artist === 'string' ? artist : artist?.name)).filter(Boolean).join(', ')
            : track?.artist || track?.artistName;
        const sourceId = track?.uri || track?.trackUri || track?.id;
        return {
            title: track?.name || track?.trackName || track?.title || track?.track,
            artist: artists,
            album: typeof track?.album === 'string' ? track.album : track?.album?.name || track?.albumName,
            isrc: track?.external_ids?.isrc || track?.isrc,
            version: track?.version,
            url: track?.external_urls?.spotify || track?.url,
            source: 'spotify',
            sourceId: typeof sourceId === 'string' ? sourceId.replace(/^spotify:track:/i, '') : ''
        };
    }

    function parse(text) {
        if (typeof text !== 'string' || !text.trim()) throw new Error('Paste a song list or select an export file.');
        const input = text.replace(/^\uFEFF/, '').trim();
        if (/^[\[{]/.test(input)) return parseSpotify(input);
        const firstLine = input.split(/\r?\n/, 1)[0];
        if (/[,;\t|]/.test(firstLine) && !splitTitle(firstLine).artist) return parseCsv(input);
        if (headerKey(firstLine) === 'title') return parseCsv(input);
        return input.split(/\r?\n/).filter(clean).map(splitTitle);
    }

    function compareNames(a, b) {
        const sameSource = normalize(a.source) && normalize(a.source) === normalize(b.source);
        const idA = clean(a.sourceId).replace(/^spotify:track:/i, '');
        const idB = clean(b.sourceId).replace(/^spotify:track:/i, '');
        const versionA = normalize(a.version);
        const versionB = normalize(b.version);
        if (versionA && versionB && versionA !== versionB) return '';
        if (versionA !== versionB || (sameSource && idA && idB && idA !== idB) ||
            (a.isrc && b.isrc && normalize(a.isrc) !== normalize(b.isrc)) ||
            (a.album && b.album && normalize(a.album) !== normalize(b.album))) return 'ambiguous';
        return 'duplicate';
    }

    function preview(text, existingArray = []) {
        const result = { added: [], duplicates: [], ambiguous: [], invalid: 0 };
        // Compare recording variants only within the same artist/title bucket.
        // Stable identifiers still match across spelling and language changes.
        const ids = new Set();
        const names = new Map();
        function identify(item) {
            const keys = [];
            if (item.source && item.sourceId) keys.push(JSON.stringify([normalize(item.source), item.sourceId.replace(/^spotify:track:/i, '')]));
            if (item.isrc) keys.push('isrc:' + normalize(item.isrc).replace(/ /g, ''));
            if (item.url) keys.push('url:' + item.url);
            if (keys.some(key => ids.has(key))) return 'duplicate';
            const name = JSON.stringify([normalize(item.artist), normalize(item.title)]);
            const group = names.get(name) || [];
            const comparisons = group.map(existing => compareNames(item, existing));
            if (comparisons.includes('duplicate')) return 'duplicate';
            keys.forEach(key => ids.add(key));
            group.push(item);
            names.set(name, group);
            return comparisons.includes('ambiguous') ? 'ambiguous' : 'new';
        }
        existingArray.forEach(identify);
        for (const row of parse(text)) {
            try {
                const item = validate(row);
                const match = identify(item);
                if (match === 'duplicate') result.duplicates.push(item);
                else if (match === 'ambiguous') result.ambiguous.push(item);
                else result.added.push(item);
            } catch {
                result.invalid++;
            }
        }
        if (!result.added.length && !result.duplicates.length && !result.ambiguous.length) {
            throw new Error('No usable songs were found. Include a title and an artist for each song.');
        }
        return result;
    }

    function sameRecording(a, b) {
        if (a.sourceId && b.sourceId && normalize(a.source) === "spotify" && normalize(b.source) === "spotify") {
            return a.sourceId.replace(/^spotify:track:/i, '') === b.sourceId.replace(/^spotify:track:/i, '');
        }
        if (a.isrc && b.isrc) return normalize(a.isrc) === normalize(b.isrc);
        return normalize(a.title) === normalize(b.title) && normalize(a.artist) === normalize(b.artist)
            && compareNames(a, b) === 'duplicate';
    }

    return { preview, validate, normalize, sameRecording };
})();

if (typeof module !== 'undefined') module.exports = HarpFavoriteImport;
