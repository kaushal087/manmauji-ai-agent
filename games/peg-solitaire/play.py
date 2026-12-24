HOLES = [(r, c) for r in range(5) for c in range(r + 1)]
STEPS = ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1))


def main():
    labels = {cell: i for i, cell in enumerate(HOLES, 1)}
    pegs = set(HOLES[1:])
    while True:
        for r in range(5):
            spaces = " " * (2 * (4 - r))
            print(spaces + " ".join(
                f"{labels[r, c]:02}{'*' if (r, c) in pegs else '.'}"
                for c in range(r + 1)
            ))

        jumps = {}
        for r, c in pegs:
            for dr, dc in STEPS:
                middle = (r + dr, c + dc)
                end = (r + 2 * dr, c + 2 * dc)
                if middle in pegs and end in labels and end not in pegs:
                    jumps[labels[r, c], labels[end]] = ((r, c), middle, end)

        if not jumps:
            print("You win!" if len(pegs) == 1 else f"No jumps left. {len(pegs)} pegs remain.")
            return
        move = input("Enter start and landing hole numbers, or q: ").strip().lower()
        if move == "q":
            return
        try:
            start, end = map(int, move.split())
        except ValueError:
            print("Enter two hole numbers, for example 4 1.")
            continue
        if (start, end) not in jumps:
            print("Jump over one peg into an empty hole in a straight line.")
            continue
        source, middle, landing = jumps[start, end]
        pegs.remove(source)
        pegs.remove(middle)
        pegs.add(landing)


if __name__ == "__main__":
    main()
