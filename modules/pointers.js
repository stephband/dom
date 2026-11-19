
/**
pointers(selectors, node)

Calls pointer event handlers per-selector with a data object that is associated
with a single pointerId. The first handler called for a given pointerId receives
`accumulator` as a `data`, the return value of the handler becomes the
accumulator `data` of the next handler. All handlers and options are optional.

```js
pointers(element, {
    '.selector': {
        device:        'mouse pen touch',
        pointerdown:   (data, element, e) => { ... },
        pointermove:   (data, element, e) => { ... },
        pointerup:     (data, element, e) => { ... },
        pointercancel: (data, element, e) => { ... },
        pointerdone:   (data, element, e) => { ... }
    }
}, accumulator)
```

It is a Very Good Idea to style whatever element is being gestured with
`touch-action: none` to avoid the browser sending `pointercancel` events when it
thinks you are trying to perform some native pan or scroll
([MDN touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/touch-action))
*/

import get      from 'fn/get.js';
import overload from 'fn/overload.js';


const assign = Object.assign;

const userSelect = 'webkitUserSelect' in document.body.style ?
    'webkitUserSelect' :
    'userSelect' ;

const config = {
    ignoreTags: {
        textarea: true,
        input: true,
        select: true
    }
};

function hasAnyProperty(object) {
    let key;
    for (key in object) return true;
    return false;
}

//let clickSuppressionTimestamp = -Infinity;

//function stopPropagation(e) {
//    if (e.timeStamp - clickSuppressionTimestamp > 60) { return; }
//    e.stopPropagation();
//    e.preventDefault();
//}


/* Pointerdown handler */

function isIgnoreTag(e) {
    const tag = e.target.tagName;
    return tag && (!!config.ignoreTags[tag.toLowerCase()] || e.target.draggable);
}

function done(store, point, e, userSelectState) {
    const { node, pointerdone, data } = point;
    // If pointerdone handler
    if (pointerdone) pointerdone(data, node, e);
    // Release pointer capture
    node.releasePointerCapture(e.pointerId);
    // Remove point from store of pointer ids
    delete store[e.pointerId];
    // If store has no pointers left
    if (!hasAnyProperty(store)) {
        // Reset text selectability
        document.body.style[userSelect] = userSelectState;
    }
}

class Pointers {
    constructor(node, selectors, data) {
        this.node      = node;
        this.selectors = selectors;
        this.data      = data;
        this.store     = {};

        this.node.addEventListener('pointerdown', this);
        this.node.addEventListener('contextmenu', this);
        document.addEventListener('pointermove', this);
        document.addEventListener('pointerup', this);
        document.addEventListener('pointercancel', this);

    }

    stop() {
        this.node.removeEventListener('pointerdown', this);
        this.node.removeEventListener('contextmenu', this);
        document.removeEventListener('pointermove', this);
        document.removeEventListener('pointerup', this);
        document.removeEventListener('pointercancel', this);
    }
}

assign(Pointers.prototype, {
    handleEvent: overload(get('type'), {
        contextmenu: function(e) {
            const { selectors } = this;

            // Check target matches selector
            const target = e.target;
            let selector;
            for (selector in selectors) {
                const node = target.closest(selector);
                if (node) {
                    const { contextmenu } = selectors[selector];
                    if (contextmenu) contextmenu(this.data || null, node, e);
                }
            }
        },

        pointerdown: function(e) {
            // Ignore non-primary buttons
            if (e.button !== 0) return;

            // Check pointer type is in options
            //if (this.options.device && !this.options.device.includes(e.pointerType)) return;

            // Ignore form and interactive elements
            if (isIgnoreTag(e)) return;

            const { selectors, store } = this;

            if (store[e.pointerId]) throw new Error(`Events for pointer ${ e.pointerId } are already being streamed`);

            if (!hasAnyProperty(store)) {
                // For the duration of us dragging the pointer around we need to
                // prevent text selection on the document. Note doing this does not
                // deselect any text that has already been selected.
                this.userSelectState = document.body.style[userSelect];
                document.body.style[userSelect] = 'none';
            }

            // Check target matches selector
            const target = e.target;
            let selector;
            for (selector in selectors) {
                const node = target.closest(selector);
                if (node) {
                    const { device, pointerdown, pointermove, pointerup, pointercancel, pointerdone } = selectors[selector];

                    // Check pointer type is in device
                    if (device && !device.includes(e.pointerType)) continue;

                    let data = this.data || null;

                    if (pointerdown) {
                        data = pointerdown(data, node, e);
                    }

                    if (pointermove || pointerup || pointercancel || pointerdone) {
                        // Encourage pointer events for this pointerId to come from this element
                        node.setPointerCapture(e.pointerId);
                        // Keep a record of pointers
                        store[e.pointerId] = { node, data, pointermove, pointerup, pointercancel, pointerdone };
                    }

                    return;
                }
            }
        },

        pointermove: function(e) {
            const store = this.store;
            const point = store[e.pointerId];
            // If there is no point fast out
            if (!point) return;
            const { node, pointermove, data } = point;
            // Check for a move handler
            if (pointermove) point.data = pointermove(data, node, e);
        },

        pointerup: function(e) {
            const store = this.store;
            const point = store[e.pointerId];
            // If there is no point fast out
            if (!point) return;
            const { node, pointerup, data } = point;
            // Check for a done handler
            if (pointerup) pointerup(data, node, e);
            // Finish gesture
            done(store, point, e, this.userSelectState);
        },

        pointercancel: function(e) {
            const store = this.store;
            const point = store[e.pointerId];
            // If there is no point fast out
            if (!point) return;
            const { node, pointercancel, data } = point;
            // Check for a cancel handler
            if (pointercancel) pointercancel(data, node, e);
            // Finish gesture
            done(store, point, e, this.userSelectState);
        }
    })
});


/* Gestures */

export default function pointers(node, selectors, data) {
    return new Pointers(node, selectors, data);
}
