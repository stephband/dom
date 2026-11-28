
const once = { once: true };

let current;

class DialogHandler {
    constructor(dialog, resolve, reject) {
        this.id      = dialog.id;
        this.element = dialog;
        this.resolve = resolve;
        this.reject  = reject;
        this.modal   = dialog.getAttribute('modal') !== null;

        dialog.returnValue = '';
        dialog.addEventListener('close', this, once);
        dialog.addEventListener('submit', this);
        dialog.addEventListener('click', this);

        if (this.modal) {
            dialog.showModal();
        }
        else {
            dialog.show();
        }
    }

    handleEvent(e) {
        switch (e.type) {
            case 'close': {
                const { resolve, reject } = this;

                // The close event fires async so this may arrive after another
                // dialog has been opened, in which case current will be updated
                if (this === current) current = undefined;

                // Where data has not been set returnValue is value of clicked
                // submit button
                resolve(this.data || e.target.returnValue || undefined);

                this.element.removeEventListener('close', this);
                this.element.removeEventListener('submit', this);
                this.element.removeEventListener('click', this);

                break;
            }

            case 'submit': {
                // Get form data
                const data = new FormData(e.target);
                // Inspect it to see if it contains any entries
                if (!data.entries().next().value) return;
                // Set form contents as dialog data
                this.data = Object.fromEntries(data);

                break;
            }

            case 'click': {
                const button = e.target.closest('[name]');
                if (!button) return;
                switch(button.name) {
                    case 'close':
                    case 'cancel':
                        this.element.close('');
                        e.preventDefault();
                }

                break;
            }
        }
    }
}

export default function requestDialog(element, root = document, anchorname = '') {
    // If element is an id string get element
    if (typeof element === 'string') {
        element = root.getElementById(element);
    }

    // Set position anchor name
    element.style['position-anchor'] = anchorname;

    if (current) {
        if (current.id === element.id) return current.promise;
        else current.element.close('');
    }

    // Create new promise
    const promise = new Promise((resolve, reject) => {
        current = new DialogHandler(element, resolve, reject);
    });

    // Assign to current
    return (current.promise = promise);
}

export function closeCurrentDialog() {
    if (current) current.element.close('');
}
