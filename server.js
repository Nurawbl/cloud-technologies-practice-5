const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

const files = [
  { id: 1, name: 'lecture-cloud.pdf', type: 'application/pdf', sizeMb: 2.4, owner: 'student01' },
  { id: 2, name: 'lab-notes.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', sizeMb: 0.8, owner: 'student01' },
  { id: 3, name: 'diagram.png', type: 'image/png', sizeMb: 1.1, owner: 'student02' }
];

app.get('/', (req, res) => {
  res.send('Cloud file catalog is running');
});

app.get('/info', (req, res) => {
  res.json({ status: 'ok', variant: process.env.STUDENT_VARIANT || 'not-set' });
});

app.get('/files', (req, res) => {
  res.json(files);
});

app.listen(PORT, () => console.log(`Server started on ${PORT}`));
