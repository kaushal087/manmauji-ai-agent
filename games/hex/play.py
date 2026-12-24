SIZE = 7
NEIGHBORS = ((-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0))


def connected(board, mark):
    edge = ((0, i) if mark == "X" else (i, 0) for i in range(SIZE))
    seen = {(r, c) for r, c in edge if board[r][c] == mark}
    frontier = list(seen)
    while frontier:
        r, c = frontier.pop()
        if (r if mark == "X" else c) == SIZE - 1:
            return True
        for dr, dc in NEIGHBORS:
            nr, nc = r + dr, c + dc
            if (0 <= nr < SIZE and 0 <= nc < SIZE
                    and (nr, nc) not in seen and board[nr][nc] == mark):
                seen.add((nr, nc))
                frontier.append((nr, nc))
    return False


def show(board):
    print("   " + " ".join(str(i) for i in range(1, SIZE + 1)))
    for r, row in enumerate(board, 1):
        print(" " * (r - 1) + f"{r}: " + " ".join(row))


def main():
    board = [["."] * SIZE for _ in range(SIZE)]
    mark = "X"
    while True:
        show(board)
        move = input(f"{mark}, enter row and column, or q: ").strip().lower()
        if move == "q":
            return
        try:
            r, c = (int(value) - 1 for value in move.split())
        except ValueError:
            print("Enter two numbers, for example 3 4.")
            continue
        if not (0 <= r < SIZE and 0 <= c < SIZE) or board[r][c] != ".":
            print("Choose an empty cell on the board.")
            continue
        board[r][c] = mark
        if connected(board, mark):
            show(board)
            print(f"{mark} connects their sides and wins!")
            return
        mark = "O" if mark == "X" else "X"


if __name__ == "__main__":
    main()
