const modal = document.querySelector('dialog');
const frame = modal.querySelector('img');
const video = modal.querySelector('video');
const pager = modal.querySelector('.pager');
const teaser = document.querySelector('.teaser');
const shots = Array.from(document.querySelectorAll('.shots a'), link => ({
  src: link.href,
  title: link.querySelector('img').alt,
}));
shots.push(
  {src: 'assets/flight.jpg', title: '战机飞越天赐庄'},
  {src: 'assets/burst.jpg', title: '室内攻防'},
  {src: 'assets/library.jpg', title: '从空中看图书馆'}
);
let position = 0;

function showImage(index) {
  position = (index + shots.length) % shots.length;
  const shot = shots[position];
  frame.alt = shot.title;
  frame.src = shot.src;
  pager.querySelector('span').textContent = (position + 1) + ' / ' + shots.length + '　' + shot.title;
}

function openViewer(event, isVideo) {
  if (!modal.showModal || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return false;
  event.preventDefault();
  frame.hidden = pager.hidden = isVideo;
  video.hidden = !isVideo;
  modal.showModal();
  return true;
}

document.querySelectorAll('.shots a').forEach((link, index) => {
  link.addEventListener('click', event => {
    if (openViewer(event, false)) showImage(index);
  });
});
pager.firstElementChild.onclick = () => showImage(position - 1);
pager.lastElementChild.onclick = () => showImage(position + 1);
modal.addEventListener('keydown', event => {
  if (frame.hidden) return;
  if (event.key === 'ArrowRight') showImage(position + 1);
  if (event.key === 'ArrowLeft') showImage(position - 1);
});
teaser.addEventListener('click', event => {
  if (!openViewer(event, true)) return;
  video.src = teaser.href;
  video.play().catch(() => { /* Native controls remain available. */ });
});
modal.querySelector('.close').onclick = () => modal.close();
modal.addEventListener('click', event => {
  if (event.target === modal) modal.close();
});
modal.addEventListener('close', () => {
  if (video.hasAttribute('src')) {
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
});
document.querySelector('#signing').onclick = () => {
  document.querySelector('#ios-guide').open = true;
};
