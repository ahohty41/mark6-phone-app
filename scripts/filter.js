const search = document.getElementById('search')
const entries = Array.from(document.querySelectorAll('.entry'), node => ({
  node, text: node.firstChild.textContent + ' ' + node.querySelector('time').dateTime
}))
function filter() {
  const term = search.value.trim().normalize('NFKC').replaceAll('.', '-')
  let count = 0
  for (const {node, text} of entries) {
    node.hidden = !text.includes(term)
    if (!node.hidden) count++
  }
  document.getElementById('count').textContent = '共 ' + count + ' 期'
  document.getElementById('empty').hidden = count !== 0
}
search.addEventListener('input', filter)
filter()
