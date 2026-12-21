const app = document.querySelector<HTMLElement>('#app');
if (!app) throw new Error('Missing #app');

const heading = document.createElement('h1');
heading.textContent = 'EqImage';

const note = document.createElement('p');
note.textContent = 'Photos stay on this device.';

app.append(heading, note);
