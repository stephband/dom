
/**
longestIncreasingSubsequence(sources)

Computes a longest strictly increasing subsequence of non-negative integer
indices in `sources` (ignoring entries `< 0`, which represent newly inserted
items). Returns a `Uint8Array` of the same length where `1` flags positions
belonging to the anchored subsequence and `0` flags positions that must move
or be inserted.
**/

function longestIncreasingSubsequence(sources) {
    const length = sources.length;
    // tails[k] holds the index in `sources` of the smallest tail for length k + 1
    const tails  = [];
    const preds  = new Int32Array(length);

    let j = -1;
    while (++j < length) {
        const value = sources[j];
        // Ignore newly inserted items
        if (value < 0) continue;

        // Fast path: extends the longest increasing subsequence found so far
        const last = tails.length - 1;
        if (last < 0 || sources[tails[last]] < value) {
            preds[j] = last < 0 ? -1 : tails[last];
            tails.push(j);
            continue;
        }

        // Binary search for the smallest tail >= value
        let lo = 0;
        let hi = last;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (sources[tails[mid]] < value) lo = mid + 1;
            else hi = mid;
        }

        // Update tail and link predecessor
        preds[j]  = lo > 0 ? tails[lo - 1] : -1;
        tails[lo] = j;
    }

    // Backtrack from end of longest subsequence and flag anchored positions
    const anchored = new Uint8Array(length);
    let idx = tails.length ? tails[tails.length - 1] : -1;
    while (idx !== -1) {
        anchored[idx] = 1;
        idx = preds[idx];
    }

    return anchored;
}


/**
updateNodes(values, parent, node, createNode, isNodeOfValue, isRemovable)

Reconciles the contiguous slice of removable child elements of `parent` starting
at `node` (defaulting to `parent.firstElementChild`) against `values`. Obsolete
elements are removed, new elements are created via `createNode(value)`, and
reordered survivors are moved minimally using longest increasing subsequence so
anchored nodes stay untouched in the DOM. Non-element siblings (such as
whitespace text nodes) are skipped; scanning stops at the first element where
`isRemovable(el)` is falsy.
**/

function returnTrue() {
    return true;
}

export default function updateNodes(values, parent, node = parent.firstElementChild, createNode, isNodeOfValue, isRemoveable = returnTrue) {
    // Advance past any leading non-element sibling (e.g. whitespace text node)
    let cur = node;
    while (cur && cur.nodeType !== 1) cur = cur.nextSibling;

    // Collect the contiguous removable element slice and record the trailing anchor
    const existing = [];
    while (cur && isRemoveable(cur)) {
        existing.push(cur);
        cur = cur.nextElementSibling;
    }
    const anchor = cur || null;

    const oldLen  = existing.length;
    const nextLen = values.length;
    const used    = new Uint8Array(oldLen);
    // Map each target slot j -> matched index in `existing` (-1 for new nodes)
    const sources = new Int32Array(nextLen);

    for (let j = 0; j < nextLen; ++j) {
        const value = values[j];
        let found   = -1;
        for (let k = 0; k < oldLen; ++k) {
            if (!used[k] && isNodeOfValue(existing[k], value)) {
                used[k] = 1;
                found   = k;
                break;
            }
        }
        sources[j] = found;
    }

    // Phase A: remove obsolete elements not matched by any target value
    for (let k = 0; k < oldLen; ++k) {
        if (!used[k]) existing[k].remove();
    }

    // Phase B: detect whether surviving elements changed relative order
    let maxIdx = -1;
    let moved  = false;
    for (let j = 0; j < nextLen; ++j) {
        const idx = sources[j];
        if (idx === -1) continue;
        if (idx < maxIdx) {
            moved = true;
            break;
        }
        maxIdx = idx;
    }

    // Compute LIS only when surviving nodes actually reordered
    const anchored = moved ? longestIncreasingSubsequence(sources) : null;

    // Phase C: walk backwards from `anchor`, inserting new and moving non-LIS nodes
    let nextAnchor = anchor;
    for (let j = nextLen - 1; j >= 0; --j) {
        const idx = sources[j];

        if (idx === -1) {
            const el    = createNode(values[j]);
            const first = el.nodeType === 11 ? el.firstChild : el;
            parent.insertBefore(el, nextAnchor);
            if (first) nextAnchor = first;
            continue;
        }

        const el = existing[idx];
        // Leave LIS-anchored survivors untouched in place
        if (anchored && !anchored[j]) {
            parent.insertBefore(el, nextAnchor);
        }
        nextAnchor = el;
    }
}
