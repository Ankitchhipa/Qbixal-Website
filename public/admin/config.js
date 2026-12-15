// Address of the Rydo server. On this Mac (run-server.sh) the panel uses the local server instead.
window.RYDO_API = ['localhost', '127.0.0.1'].includes(location.hostname) ? '' : 'https://rydo-api-kjhl.onrender.com';
