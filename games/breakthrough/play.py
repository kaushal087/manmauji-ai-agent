SIZE = 8
COLUMNS = "abcdefgh"


def moves(board, mark):
    step = -1 if mark == "X" else 1
    for r, row in enumerate(board):
        target = r + step
        if not 0 <= target < SIZE:
            continue
        for c, cell in enumerate(row):
            if cell != mark:
                continue
            for dc in (-1, 0, 1):
                col = c + dc
                if 0 <= col < SIZE:
                    landing = board[target][col]
                    if landing == "." or (dc != 0 and landing != mark):
                        yield (r, c), (target, col)


def square(text):
    if len(text) != 2 or text[0] not in COLUMNS or text[1] not in "12345678":
        raise ValueError("Invalid square")
    return SIZE - int(text[1]), COLUMNS.index(text[0])


def show(board):
    for r, row in enumerate(board):
        print(SIZE - r, " ".join(row))
    print("  " + " ".join(COLUMNS))


def main():
    board = [list(mark * SIZE) for mark in ("O", "O", ".", ".", ".", ".", "X", "X")]
    mark, opponent = "X", "O"
    while True:
        show(board)
        legal = set(moves(board, mark))
        if not legal:
            print(f"{mark} has no legal moves. {opponent} wins!")
            return
        move = input(f"{mark}, enter start and destination, or q: ").strip().lower()
        if move == "q":
            return
        try:
            start, end = map(square, move.split())
        except ValueError:
            print("Enter two squares, for example a2 b3.")
            continue
        if (start, end) not in legal:
            print("Choose one of your pawns and a legal forward move.")
            continue
        r, c = start
        rr, cc = end
        board[r][c], board[rr][cc] = ".", mark
        if rr == (0 if mark == "X" else SIZE - 1):
            show(board)
            print(f"{mark} reaches the far rank and wins!")
            return
        mark, opponent = opponent, mark


if __name__ == "__main__":
    main()
