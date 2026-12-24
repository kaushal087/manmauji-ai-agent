def wins(board, row, col, mark):
    for dr, dc in ((1, 0), (0, 1), (1, 1), (1, -1)):
        count = 1
        for sign in (-1, 1):
            r, c = row + sign * dr, col + sign * dc
            while 0 <= r < 6 and 0 <= c < 7 and board[r][c] == mark:
                count += 1
                r += sign * dr
                c += sign * dc
        if count >= 4:
            return True
    return False


def main():
    board = [["."] * 7 for _ in range(6)]
    mark = "X"
    result = ""
    while True:
        print("1 2 3 4 5 6 7")
        for cells in board:
            print(" ".join(cells))
        if result:
            print(result)
            return
        move = input(f"{mark}, column (1-7) or q: ").strip().lower()
        if move == "q":
            return
        if len(move) != 1 or move not in "1234567":
            print("Choose a column from 1 to 7.")
            continue
        col = int(move) - 1
        if board[0][col] != ".":
            print("That column is full.")
            continue
        row = next(r for r in range(5, -1, -1) if board[r][col] == ".")
        board[row][col] = mark
        if wins(board, row, col, mark):
            result = f"{mark} wins!"
        elif "." not in board[0]:
            result = "Draw."
        mark = "O" if mark == "X" else "X"


if __name__ == "__main__":
    main()
