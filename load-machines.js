document.addEventListener('DOMContentLoaded', () => {
  fetch('machines.json')
    .then(res => res.json())
    .then(machines => {
      const container = document.getElementById('machine-list');
      machines.forEach(machine => {
        const div = document.createElement('div');
        div.className = 'machine-card';
        div.innerHTML = `
          <img src="images/bambuX1C.png" alt="${machine.name}" class="machine-img">
          <h3>${machine.name}</h3>
          <p>${machine.description}</p>
          <a href="machines/${machine.folder}/index.html">View</a>
        `;
        container.appendChild(div);
      });
    })
    .catch(err => {
      console.error('Could not load machine list:', err);
    });
});

