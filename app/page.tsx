export default function Home() {
  return (
    <main className="spec-sheet">
      <header className="masthead">
        <span className="wordmark">PackGrade</span>
        <span>Food packaging</span>
      </header>
      <div className="intro">
        <h1>What makes a pack hard to recycle?</h1>
        <p>
          PackGrade estimates how much of a food pack can be recycled by design
          and shows where a change in material could help.
        </p>
      </div>
      <footer>
        Packaging data by <a href="https://world.openfoodfacts.org/">Open Food Facts</a>
      </footer>
    </main>
  );
}
