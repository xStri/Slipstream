<?php
    $server = "localhost";
    $username = "root";  
    $password = "fuZ:/3f3a+IT";  // "eccbc87e4b";

    $conn = mysqli_connect($server, $username, $password);
    if (!$conn) die("Couldn't connect to database: " . mysqli_error($conn));

    $dbSelected = mysqli_select_db($conn, "slipstream");
    if (!$dbSelected) die("Couldn't select schema - " . mysqli_error($conn) . "<br>");

    // Selects the entire leaderboard table and displays it in HTML.

    $rankingLimit = $_REQUEST["limit"];

    $result = mysqli_query($conn, "SELECT * FROM leaderboard ORDER BY score DESC LIMIT $rankingLimit;" );
    if (mysqli_num_rows($result) < 1) {
        echo "No data found!";
        die();
    }

    while ($row = mysqli_fetch_assoc($result)) {
        $displayName = $row["username"];
        $highScore = $row["score"];
        $recordDate = $row["date_recorded"];

        echo "
            <tr>
                <td>$displayName</td>
                <td>$highScore</td>
                <td>$recordDate</td>
            </tr>
        ";
    }

    mysqli_close($conn);  // optional
?>