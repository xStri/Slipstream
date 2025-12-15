<?php
    $server = "localhost";
    $username = "root";
    $password = "fuZ:/3f3a+IT";  // "eccbc87e4b";

    $conn = mysqli_connect($server, $username, $password);
    if (!$conn) die("Couldn't connect to database: " . mysqli_error($conn));

    echo "Connected successfully <br>";


    $dbCreated = mysqli_query($conn, "CREATE DATABASE IF NOT EXISTS slipstream");
    
    echo mysqli_error($conn) . "<br>";
    if (!$dbCreated) die();
    
    echo "Created database <br>";


    $dbSelected = mysqli_select_db($conn, "slipstream"); 

    
    $leaderboardCreated = mysqli_multi_query($conn, 
        "CREATE TABLE IF NOT EXISTS leaderboard (
            username VARCHAR(20) PRIMARY KEY,
            score INT,
            date_recorded DATETIME
        )"
    );
    
    echo mysqli_error($conn) . "<br>";
    if (!$leaderboardCreated) die(); 

    echo "Created leaderboard table <br>";


    mysqli_close($conn);
?>