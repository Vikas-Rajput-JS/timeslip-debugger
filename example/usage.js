/**
 * Example usage of Timeslip Debugger
 * 
 * This demonstrates how to use the package in a Node.js or browser environment
 */

// Browser example
if (typeof window !== 'undefined') {
  const { quickStart } = require('../dist/index.js');
  
  const debug = quickStart();
  
  console.log('Application starting...');
  console.warn('This is a warning');
  
  let state = {
    users: ['Alice', 'Bob'],
    count: 2
  };
  
  debug.snapshot('initialState', state);
  
  fetch('https://jsonplaceholder.typicode.com/users/1')
    .then(res => res.json())
    .then(data => {
      console.log('User data:', data);
      debug.snapshot('userData', data);
      
      // Stop and save
      debug.stop();
      debug.save('example-recording.json');
    })
    .catch(err => {
      console.error('Error:', err);
      debug.stop();
      debug.save('error-recording.json');
    });
}

if (typeof window === 'undefined') {
  const { createRecorder, createPlayback } = require('../dist/index.js');
  
  const recorder = createRecorder();
  recorder.start();
  
  console.log('Server starting...');
  console.info('Processing request');
  
  let requestData = {
    method: 'GET',
    path: '/api/users',
    timestamp: Date.now()
  };
  
  recorder.snapshot('requestData', requestData, 'server');
  
  console.log('Request processed');
  
  recorder.stop();
  
  const recording = recorder.export();
  console.log('Recording exported:', recording.length, 'bytes');
  
  recorder.save('server-recording.json');
  
  const fs = require('fs');
  const sessionData = fs.readFileSync('server-recording.json', 'utf-8');
  const session = JSON.parse(sessionData);
  
  const playback = createPlayback(session);
  
  console.log('\n--- Starting Playback ---');
  playback.play({
    speed: 2,
    onComplete: () => {
      console.log('\n--- Playback Complete ---');
    }
  });
}

