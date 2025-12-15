<?php
    $server = "localhost";
    $username = "root";
    $password = "fuZ:/3f3a+IT";  // "eccbc87e4b";

    $conn = mysqli_connect($server, $username, $password);
    if (!$conn) die("Couldn't connect to database: " . mysqli_error($conn));

    $dbSelected = mysqli_select_db($conn, "slipstream");
    if (!$dbSelected) die("Couldn't select schema - " . mysqli_error($conn));

    // Uploads the given high score to leaderboard table. 
    // (TODO: validation?)

    $displayName = (string) $_POST["displayName"];
    $highScore = (int) $_POST["highScore"];

    if (!$displayName) {
        echo "High score failed to upload - Invalid username!";
        die();
    }
    
    $playerName = '"' . $displayName . '"';  // for use in queries

    $previousScore = mysqli_query($conn, "SELECT score FROM leaderboard WHERE username = $playerName LIMIT 1;" );
    if ($previousScore) {  // Compare new score to previous
        $previousScore = mysqli_fetch_assoc($previousScore);
        if ($previousScore) {
            $previousScore = $previousScore["score"];

            if ($highScore <= $previousScore) {
                echo "Previous Best: $previousScore <br>
                    Nice try, $displayName!";
                die();
            } else {
                $scoreInserted = mysqli_query($conn, "UPDATE leaderboard SET score=$highScore, date_recorded=now() WHERE username = $playerName LIMIT 1;" );

                echo mysqli_error($conn) . "<br>";
                if (!$scoreInserted) die(); 

                echo "New High Score Uploaded!";
                die();
            }
        }
    }

    $scoreInserted = mysqli_query($conn, "INSERT INTO leaderboard(username, score, date_recorded) VALUES($playerName, $highScore, now());" );

    echo mysqli_error($conn) . "<br>";
    if (!$scoreInserted) die(); 

    echo "High Score Uploaded!";
?>