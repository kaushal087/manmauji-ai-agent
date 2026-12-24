SIZE = 8
DIRECTIONS = [(r, c) for r in (-1, 0, 1) for c in (-1, 0, 1) if r or c]


def captures(board, row, col, mark, opponent):
    if board[row][col] != ".":
        return []
    taken = []
    for dr, dc in DIRECTIONS:
        r, c = row + dr, col + dc
        line = []
        while 0 <= r < SIZE and 0 <= c < SIZE and board[r][c] == opponent:
            line.append((r, c))
            r, c = r + dr, c + dc
        if 0 <= r < SIZE and 0 <= c < SIZE and board[r][c] == mark:
            taken.extend(line)
    return taken


def main():
    board = [["."] * SIZE for _ in range(SIZE)]
    board[3][3] = board[4][4] = "O"
    board[3][4] = board[4][3] = "X"
    mark, opponent = "X", "O"
    passed = False
    while True:
        options = {}
        for r in range(SIZE):
            for c in range(SIZE):
                flipped = captures(board, r, c, mark, opponent)
                if flipped:
                    options[r, c] = flipped
        print("  1 2 3 4 5 6 7 8")
        for r, row in enumerate(board):
            print(r + 1, " ".join("+" if (r, c) in options else cell
                                  for c, cell in enumerate(row)))

        if not options:
            if passed:
                x = sum(row.count("X") for row in board)
                o = sum(row.count("O") for row in board)
                print(f"X: {x}, O: {o}.", "Draw." if x == o else f"{'X' if x > o else 'O'} wins!")
                return
            print(f"{mark} has no legal move and passes.")
            mark, opponent = opponent, mark
            passed = True
            continue

        move = input(f"{mark}, enter row and column, or q: ").strip().lower()
        if move == "q":
            return
        try:
            r, c = (int(value) - 1 for value in move.split())
        except ValueError:
            print("Enter two numbers, for example 3 4.")
            continue
        if (r, c) not in options:
            print("Choose a square marked +.")
            continue
        board[r][c] = mark
        for rr, cc in options[r, c]:
            board[rr][cc] = mark
        mark, opponent = opponent, mark
        passed = False


if __name__ == "__main__":
    main()
