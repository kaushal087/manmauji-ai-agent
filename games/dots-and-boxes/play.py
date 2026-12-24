SIZE = 3


def show(edges, boxes):
    print("   " + "   ".join(str(i) for i in range(1, SIZE + 2)))
    for r in range(SIZE + 1):
        segments = ["---" if ("h", r, c) in edges else "   " for c in range(SIZE)]
        print(f"{r + 1}  +" + "+".join(segments) + "+")
        if r < SIZE:
            row = "   "
            for c in range(SIZE + 1):
                row += "|" if ("v", r, c) in edges else " "
                if c < SIZE:
                    row += f" {boxes.get((r, c), ' ')} "
            print(row)


def main():
    edges = set()
    boxes = {}
    mark = "X"
    while True:
        show(edges, boxes)
        if len(boxes) == SIZE * SIZE:
            x = sum(owner == "X" for owner in boxes.values())
            o = len(boxes) - x
            print(f"X: {x}, O: {o}.", "Draw." if x == o else f"{'X' if x > o else 'O'} wins!")
            return
        move = input(f"{mark}, enter h/v, row, column, or q: ").strip().lower()
        if move == "q":
            return
        try:
            direction, row, col = move.split()
            r, c = int(row) - 1, int(col) - 1
        except ValueError:
            print("Enter a direction and two numbers, for example h 1 1.")
            continue
        if not ((direction == "h" and 0 <= r <= SIZE and 0 <= c < SIZE)
                or (direction == "v" and 0 <= r < SIZE and 0 <= c <= SIZE)):
            print("That edge does not fit on the board.")
            continue
        edge = direction, r, c
        if edge in edges:
            print("That edge is already drawn.")
            continue
        edges.add(edge)
        before = len(boxes)
        for rr in range(SIZE):
            for cc in range(SIZE):
                boundary = {("h", rr, cc), ("h", rr + 1, cc),
                            ("v", rr, cc), ("v", rr, cc + 1)}
                if (rr, cc) not in boxes and boundary <= edges:
                    boxes[rr, cc] = mark
        if len(boxes) == before:
            mark = "O" if mark == "X" else "X"
        else:
            print(f"{mark} completed {len(boxes) - before} box(es) and keeps the turn.")


if __name__ == "__main__":
    main()
